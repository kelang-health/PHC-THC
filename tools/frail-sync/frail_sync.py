"""Send the vulnerable groups that JHCIS knows to PRB Plus (public.prb_frail_sync_v310). Runs on the main machine.

The rules are those of the PinHouse catalogue for JHCIS, v1: third trimester (week 28 to 42, no delivery noted), physical disability, COPD and asthma.
Reads JHCIS only. Without --send it prints totals and sends nothing. Only the person number and the group leave the machine: no name, identity number or diagnosis code.
Settings are environment variables: JHCIS_DB_HOST, JHCIS_DB_PORT, JHCIS_DB_USER, JHCIS_DB_PASS, JHCIS_DB_NAME, JHCIS_PCUCODE,
and for --send SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY. Keep them in the private folder of the machine, never in this folder.
"""
from __future__ import annotations

import argparse
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request
from datetime import date, datetime, timedelta, timezone

import pymysql

TZ = timezone(timedelta(hours=7))  # the clock of the centre
AHEAD = 35  # also those who reach week 28 soon, so that a day without sending does no harm
LIVES = "p.pcucodeperson=%s AND p.typelive IN ('1','3') AND p.dischargetype='9' AND EXISTS(SELECT 1 FROM house h WHERE h.pcucode=p.pcucodeperson AND h.hcode=p.hcode AND h.hcode<>0)"
CHRONIC = ("SELECT DISTINCT p.pid FROM person p JOIN personchronic c ON c.pcucodeperson=p.pcucodeperson AND c.pid=p.pid "
           "WHERE " + LIVES + " AND c.datedischart IS NULL AND ({})")
LABEL = {"pregnant_t3": "ตั้งครรภ์ไตรมาส 3", "mobility_disab": "พิการการเคลื่อนไหว", "resp_chronic": "ทางเดินหายใจเรื้อรัง", "cardio_stroke": "หัวใจและหลอดเลือดสมอง"}


class Stop(Exception):
    """A reason, in plain words, for not sending."""


def read(conn, pcu: str, today: date, cardio: bool) -> list[dict]:
    out = []
    with conn.cursor() as c:
        try:
            c.execute("SET SESSION TRANSACTION READ ONLY")
        except pymysql.err.MySQLError:
            pass  # MySQL before 5.6.5; everything below only selects
        c.execute("START TRANSACTION WITH CONSISTENT SNAPSHOT")
        c.execute("SELECT p.pid,a.lmp,a.edc FROM person p JOIN visitancpregnancy a ON a.pcucodeperson=p.pcucodeperson AND a.pid=p.pid WHERE " + LIVES +
                  " AND NOT EXISTS(SELECT 1 FROM visitancdeliver d WHERE d.pcucodeperson=a.pcucodeperson AND d.pid=a.pid AND d.pregno=a.pregno)"
                  " AND (a.lmp>=%s OR a.edc>=%s)", (pcu, today - timedelta(days=294), today - timedelta(days=14)))
        found: dict[int, tuple[date, date]] = {}
        for pid, lmp, edc in c.fetchall():
            start = lmp if isinstance(lmp, date) else edc - timedelta(days=280) if isinstance(edc, date) else None  # a zero date comes as text or None
            if start is None:
                continue
            a, b = start + timedelta(days=196), start + timedelta(days=294)
            if b >= today and a <= today + timedelta(days=AHEAD) and (int(pid) not in found or found[int(pid)][0] < a):
                found[int(pid)] = (a, b)
        out += [{"pid": pid, "code": "pregnant_t3", "from": a.isoformat(), "to": b.isoformat()} for pid, (a, b) in sorted(found.items())]
        # Joined on the disability table of JHCIS, as PinHouse does: type 3 = physical.
        c.execute("SELECT DISTINCT p.pid FROM person p JOIN personunable1type u ON u.pcucodeperson=p.pcucodeperson AND u.pid=p.pid "
                  "JOIN cpersonincomplete t ON t.incompletecode=u.typecode WHERE " + LIVES + " AND t.incompletetype=3", (pcu,))
        out += [{"pid": int(r[0]), "code": "mobility_disab"} for r in sorted(c.fetchall())]
        c.execute(CHRONIC.format("c.chroniccode LIKE 'J44%%' OR c.chroniccode LIKE 'J45%%'"), (pcu,))
        out += [{"pid": int(r[0]), "code": "resp_chronic"} for r in sorted(c.fetchall())]
        if cardio:
            c.execute(CHRONIC.format("LEFT(c.chroniccode,3) BETWEEN 'I20' AND 'I25' OR LEFT(c.chroniccode,3)='I50' OR LEFT(c.chroniccode,3) BETWEEN 'I60' AND 'I69'"), (pcu,))
            out += [{"pid": int(r[0]), "code": "cardio_stroke"} for r in sorted(c.fetchall())]
    conn.rollback()
    return out


def post(url: str, key: str, payload: dict, tries: int = 3, wait: float = 5) -> dict:
    if not re.fullmatch(r"https://[a-z0-9-]+\.supabase\.co|http://127\.0\.0\.1:\d+", url):
        raise Stop("SUPABASE_URL ไม่ถูกต้อง")
    body, lost = json.dumps({"p": payload}).encode(), False
    for n in range(tries):
        request = urllib.request.Request(url + "/rest/v1/rpc/prb_frail_sync_v310", data=body, method="POST",
                                         headers={"apikey": key, "Authorization": "Bearer " + key, "Content-Type": "application/json"})
        try:
            with urllib.request.urlopen(request, timeout=60) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            found = re.search(r"FRAIL_[A-Z_]+(?: \d+ of \d+)?", e.read(4000).decode("utf-8", "replace"))
            reason = found.group(0) if found else ""
            if lost and reason == "FRAIL_OLDER_THAN_LAST":
                return {"already": True}  # the first try arrived, only its answer was lost
            if e.code < 500 or reason:
                raise Stop(f"Cloud ไม่รับข้อมูล: {reason or 'HTTP ' + str(e.code)}") from None
        except (urllib.error.URLError, TimeoutError, ConnectionError, ValueError):
            pass
        lost = True
        if n + 1 < tries:
            time.sleep(wait * (n + 1))
    raise Stop("ส่งไม่สำเร็จ เครือข่ายหรือ Cloud ไม่ตอบ")


def need(name: str) -> str:
    value = os.environ.get(name, "").strip()
    if not value:
        raise Stop("ยังไม่ได้ตั้งค่า " + name)
    return value


def main() -> int:
    a = argparse.ArgumentParser(description="Send the vulnerable groups of JHCIS to PRB Plus")
    a.add_argument("--send", action="store_true", help="send; without it only totals are shown")
    a.add_argument("--force", action="store_true", help="send even if more than half of a group is gone (after checking JHCIS)")
    a.add_argument("--cardio", action="store_true", help="also heart disease and stroke, when the centre uses the tenth group")
    o = a.parse_args()
    try:
        pcu, now = need("JHCIS_PCUCODE"), datetime.now(TZ)
        conn = pymysql.connect(host=need("JHCIS_DB_HOST"), port=int(os.environ.get("JHCIS_DB_PORT") or 3306), user=need("JHCIS_DB_USER"), password=need("JHCIS_DB_PASS"),
                               database=os.environ.get("JHCIS_DB_NAME") or "jhcisdb", charset="utf8", connect_timeout=10, read_timeout=120, autocommit=False)
        try:
            rows = read(conn, pcu, now.date(), o.cardio)
        finally:
            conn.close()
        codes = [k for k in LABEL if o.cardio or k != "cardio_stroke"]
        day = now.date().isoformat()
        total = " · ".join(f"{LABEL[k]} {sum(r['code'] == k and r.get('from', day) <= day for r in rows)} คน" for k in codes)
        if not rows:
            raise Stop("อ่านไม่พบใครเลย ไม่ส่ง กรุณาตรวจ JHCIS")
        if not o.send:
            print(f"[{now:%Y-%m-%d %H:%M}] ตรวจอย่างเดียว ยังไม่ส่ง · {total}")
            return 0
        answer = post(need("SUPABASE_URL").rstrip("/"), need("SUPABASE_SERVICE_ROLE_KEY"), {"pcucode": pcu, "as_of": now.isoformat(), "force": o.force, "codes": codes, "rows": rows})
        print(f"[{now:%Y-%m-%d %H:%M}] ส่งแล้ว · {total} · " + ("ส่งถึงแล้ว" if answer.get("already") else f"Cloud เก็บ {answer['kept']} ตัดออก {answer['gone']}"))
        return 0
    except Stop as e:
        print("ไม่ได้ส่ง: " + str(e), file=sys.stderr)
    except pymysql.err.MySQLError as e:
        print(f"ไม่ได้ส่ง: อ่านฐานข้อมูลไม่ได้ (รหัส {e.args[0] if e.args else '-'})", file=sys.stderr)  # the message may hold data
    return 2


if __name__ == "__main__":
    for stream in (sys.stdout, sys.stderr):
        stream.reconfigure(encoding="utf-8")
    sys.exit(main())
