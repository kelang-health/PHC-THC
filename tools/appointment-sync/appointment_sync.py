"""Send the appointments of JHCIS to PRB Plus (public.prb_appt_sync_v308). Runs on the main machine.

Reads JHCIS only. Without --send it prints totals and sends nothing. Names, identity numbers, diagnoses and remarks are never read.
Settings are environment variables: JHCIS_DB_HOST, JHCIS_DB_PORT, JHCIS_DB_USER, JHCIS_DB_PASS, JHCIS_DB_NAME, JHCIS_PCUCODE,
and for --send SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY. Keep them in the private folder of the machine, never in this folder.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request
from datetime import date, datetime, timedelta, timezone

import pymysql

TZ = timezone(timedelta(hours=7))  # the clock of the centre; JHCIS stores local days
BACK, AHEAD, MAX_ROWS = 20, 30, 20000
KINDS = {"1": "a1_medicine", "2": "a2_result", "3": "a3_wound", "4": "a4_blood", "5": "a5_dtx", "6": "a6_bp"}  # visitdiagappoint.appotype, as J-REPORT names them
NO_TABLE = 1146


class Stop(Exception):
    """A reason, in plain words, for not sending."""


def read(conn, pcu: str, start: date, end: date, today: date) -> tuple[list[tuple], set[tuple], dict[int, list[date]]]:
    with conn.cursor() as c:
        try:
            c.execute("SET SESSION TRANSACTION READ ONLY")
        except pymysql.err.MySQLError:
            pass  # MySQL before 5.6.5; everything below only selects
        c.execute("START TRANSACTION WITH CONSISTENT SNAPSHOT")
        c.execute("SELECT 'general',v.pid,a.appodate,a.appotype,a.visitno,a.diagcode FROM visitdiagappoint a JOIN visit v ON v.pcucode=a.pcucode AND v.visitno=a.visitno "
                  "WHERE a.pcucode=%s AND v.pcucodeperson=%s AND a.appodate BETWEEN %s AND %s AND COALESCE(v.flagservice,'')<>'99'", (pcu, pcu, start, end))
        rows = list(c.fetchall())
        c.execute("SELECT 'epi',pid,dateappoint,'',0,vaccinecode FROM visitepiappoint WHERE pcucodeperson=%s AND dateappoint BETWEEN %s AND %s", (pcu, start, end))
        rows += c.fetchall()
        # Appointments cancelled in J-REPORT. If the table is there but cannot be read, stop: cancelled ones would be followed up.
        try:
            c.execute("SELECT appointment_type,pid,appointment_date,COALESCE(source_visitno,0),source_code FROM jreportdb.reportjhcis_appointment_cancellations "
                      "WHERE pcucode=%s AND status='cancelled' AND appointment_date BETWEEN %s AND %s", (pcu, start, end))
            cancelled = {(t, int(p), d, int(v), str(code).casefold()) for t, p, d, v, code in c.fetchall()}
        except pymysql.err.MySQLError as e:
            if e.args[0] != NO_TABLE:
                raise
            cancelled = set()
        visits: dict[int, list[date]] = {}
        c.execute("SELECT DISTINCT pid,visitdate FROM visit WHERE pcucodeperson=%s AND pcucode=%s AND visitdate BETWEEN %s AND %s AND COALESCE(flagservice,'')<>'99'", (pcu, pcu, start, today))
        for pid, day in c.fetchall():
            visits.setdefault(int(pid), []).append(day)
    conn.rollback()
    return rows, cancelled, visits


def build(rows, cancelled, visits, pcu: str, today: date) -> list[dict]:
    """One row for each person and day: two kinds on one day are one trip."""
    days: dict[tuple[int, date], set[str]] = {}
    for source, pid, day, kind, visitno, code in rows:
        if (source, int(pid), day, int(visitno or 0), str(code).casefold()) in cancelled:
            continue
        kinds = days.setdefault((int(pid), day), set())
        name = "b_vaccine" if source == "epi" else KINDS.get(str(kind or "").strip())
        if name:
            kinds.add(name)
    out = []
    for (pid, day), kinds in sorted(days.items()):
        # The rule J-REPORT already uses: a visit that is not void, on the day or after it, is the service that was waited for.
        came = any(day <= v <= today for v in visits.get(pid, ()))
        out.append({"ref": hashlib.sha256(f"{pcu}|{pid}|{day}".encode()).hexdigest()[:40], "pid": pid, "date": day.isoformat(),
                    "kinds": sorted(kinds), "status": "attended" if came else "booked"})
    return out


def post(url: str, key: str, payload: dict, tries: int = 3, wait: float = 5) -> dict:
    if not re.fullmatch(r"https://[a-z0-9-]+\.supabase\.co|http://127\.0\.0\.1:\d+", url):
        raise Stop("SUPABASE_URL ไม่ถูกต้อง")
    body = json.dumps({"p": payload}, ensure_ascii=False).encode()
    lost = False
    for n in range(tries):
        request = urllib.request.Request(url + "/rest/v1/rpc/prb_appt_sync_v308", data=body, method="POST",
                                         headers={"apikey": key, "Authorization": "Bearer " + key, "Content-Type": "application/json"})
        try:
            with urllib.request.urlopen(request, timeout=60) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            text = e.read(4000).decode("utf-8", "replace")
            found = re.search(r"APPT_[A-Z_]+(?: \d+ of \d+)?", text)
            reason = found.group(0) if found else ""
            if lost and reason == "APPT_OLDER_THAN_LAST":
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
    a = argparse.ArgumentParser(description="Send JHCIS appointments to PRB Plus")
    a.add_argument("--send", action="store_true", help="send; without it only totals are shown")
    a.add_argument("--force", action="store_true", help="send even if more than half of the appointments are gone (after checking JHCIS)")
    o = a.parse_args()
    try:
        pcu, now = need("JHCIS_PCUCODE"), datetime.now(TZ)
        today = now.date()
        start, end = today - timedelta(days=BACK), today + timedelta(days=AHEAD)
        conn = pymysql.connect(host=need("JHCIS_DB_HOST"), port=int(os.environ.get("JHCIS_DB_PORT") or 3306), user=need("JHCIS_DB_USER"), password=need("JHCIS_DB_PASS"),
                               database=os.environ.get("JHCIS_DB_NAME") or "jhcisdb", charset="utf8", connect_timeout=10, read_timeout=120, autocommit=False)
        try:
            found = read(conn, pcu, start, end, today)
        finally:
            conn.close()
        rows = build(*found, pcu, today)
        total = (f"นัด {len(rows)} รายการ ({start} ถึง {end}) มารับบริการแล้ว {sum(r['status'] == 'attended' for r in rows)} "
                 f"พรุ่งนี้ {sum(r['date'] == (today + timedelta(days=1)).isoformat() for r in rows)} ยกเลิกใน J-REPORT {len(found[1])}")
        if not rows:
            raise Stop("อ่านไม่พบนัดเลย ไม่ส่ง กรุณาตรวจ JHCIS")
        if len(rows) > MAX_ROWS:
            raise Stop(f"นัดมากผิดปกติ ({len(rows)}) ไม่ส่ง")
        if not o.send:
            print(f"[{now:%Y-%m-%d %H:%M}] ตรวจอย่างเดียว ยังไม่ส่ง · {total}")
            return 0
        answer = post(need("SUPABASE_URL").rstrip("/"), need("SUPABASE_SERVICE_ROLE_KEY"),
                      {"pcucode": pcu, "as_of": now.isoformat(), "from": start.isoformat(), "to": end.isoformat(), "force": o.force, "rows": rows})
        kept = "ส่งถึงแล้ว" if answer.get("already") else f"Cloud เก็บ {answer['kept']} ตัดออก {answer['gone']}"
        print(f"[{now:%Y-%m-%d %H:%M}] ส่งแล้ว · {total} · {kept}")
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
