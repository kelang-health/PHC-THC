"""The sender with a made-up JHCIS database and a made-up Cloud. Never points at a real one.

TEST_MYSQL_SOCKET=<socket of a throwaway MySQL/MariaDB, root without password> TEST_MYSQL_PORT=<its port on 127.0.0.1> python3 tests/frail-v310/sync.test.py
"""
import json, os, subprocess, sys, threading
from datetime import datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
import pymysql

TOOL = Path(__file__).resolve().parents[2] / "tools/frail-sync/frail_sync.py"
today = datetime.now(timezone(timedelta(hours=7))).date()
day = lambda n: (today + timedelta(days=n)).isoformat()
db = pymysql.connect(unix_socket=os.environ["TEST_MYSQL_SOCKET"], user="root", charset="utf8", autocommit=True)
q = db.cursor()
assert "jhcisdb" not in {r[0] for r in (q.execute("SHOW DATABASES"), q.fetchall())[1]}, "not a throwaway database"
PW = "test-only-password"
for s in ["CREATE DATABASE jhcisdb CHARACTER SET utf8", "USE jhcisdb",
          "CREATE TABLE person(pcucodeperson varchar(5),pid int,hcode int,typelive char(1),dischargetype char(1),fname varchar(50))",
          "CREATE TABLE house(pcucode varchar(5),hcode int)",
          "CREATE TABLE visitancpregnancy(pcucodeperson varchar(5),pid int,pregno int,lmp date,edc date)",
          "CREATE TABLE visitancdeliver(pcucodeperson varchar(5),pid int,pregno int)",
          "CREATE TABLE personunable1type(pcucodeperson varchar(5),pid int,typecode varchar(10))",
          "CREATE TABLE cpersonincomplete(incompletecode varchar(10),incompletetype int)",
          "CREATE TABLE personchronic(pcucodeperson varchar(5),pid int,chroniccode varchar(7),datedischart date)",
          f"CREATE USER 'reader'@'127.0.0.1' IDENTIFIED BY '{PW}'", "GRANT SELECT ON jhcisdb.* TO 'reader'@'127.0.0.1'"]:
    q.execute(s)
q.executemany("INSERT INTO house VALUES(%s,%s)", [("06116", 1), ("06116", 0)])
live = {n: (1, "1", "9") for n in range(1, 40)}
live.update({20: (1, "2", "9"), 21: (1, "4", "9"), 22: (1, "3", "9"), 23: (1, "1", "1"), 24: (0, "1", "9")})
q.executemany("INSERT INTO person VALUES('06116',%s,%s,%s,%s,'SECRET NAME')", [(n, *v) for n, v in live.items()])
q.execute("INSERT INTO person VALUES('99999',1,1,'1','9','SECRET NAME')")
P = [(1, 1, day(-196), None), (2, 1, day(-195), None), (3, 1, day(-294), None), (4, 1, day(-295), None), (5, 1, day(-250), None), (6, 1, None, day(84)), (7, 1, day(-400), None), (7, 2, day(-200), None), (8, 1, day(-100), None), (20, 1, day(-250), None), (9, 1, day(-250), day(300)), (10, 1, None, None)]
q.executemany("INSERT INTO visitancpregnancy VALUES('06116',%s,%s,%s,%s)", P)
q.executemany("INSERT INTO visitancdeliver VALUES('06116',%s,%s)", [(5, 1), (7, 1)])
q.executemany("INSERT INTO cpersonincomplete VALUES(%s,%s)", [("A1", 3), ("A2", 3), ("B1", 1)])
q.executemany("INSERT INTO personunable1type VALUES('06116',%s,%s)", [(11, "A1"), (11, "A2"), (12, "B1"), (21, "A1"), (22, "A1")])
q.executemany("INSERT INTO personchronic VALUES('06116',%s,%s,%s)", [(13, "J449", None), (13, "J45", None), (14, "J459", None), (15, "J44", day(-5)), (16, "J46", None), (23, "J44", None), (24, "J44", None), (17, "I639", None), (18, "I10", None), (19, "I50", None), (25, "I26", None)])

got, script = [], []
class Cloud(BaseHTTPRequestHandler):
    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        got.append((self.path, self.headers["Authorization"], body["p"]))
        code, text = script.pop(0) if script else (200, '{"sent":1,"kept":1,"gone":0}')
        self.send_response(code); self.end_headers(); self.wfile.write(text.encode())
    def log_message(self, *a): pass
cloud = HTTPServer(("127.0.0.1", 0), Cloud); threading.Thread(target=cloud.serve_forever, daemon=True).start()
base = {**os.environ, "JHCIS_DB_HOST": "127.0.0.1", "JHCIS_DB_PORT": os.environ["TEST_MYSQL_PORT"], "JHCIS_DB_USER": "reader", "JHCIS_DB_PASS": PW, "JHCIS_PCUCODE": "06116",
        "SUPABASE_URL": f"http://127.0.0.1:{cloud.server_port}", "SUPABASE_SERVICE_ROLE_KEY": "made-up-key", "NO_PROXY": "127.0.0.1", "no_proxy": "127.0.0.1"}
def run(*args, **env):
    r = subprocess.run([sys.executable, str(TOOL), *args], env={**base, **env}, capture_output=True, text=True, encoding="utf-8", timeout=60)
    assert "Traceback" not in r.stderr, r.stderr
    assert not any(x in r.stdout + r.stderr for x in ("made-up-key", PW, "SECRET", "J44"))
    return r
ok = lambda n: print("ok  ", n)

r = run(); assert r.returncode == 0 and "ยังไม่ส่ง" in r.stdout and not got, r.stderr; ok("without --send nothing is sent")
assert "ตั้งครรภ์ไตรมาส 3 5 คน" in r.stdout and "พิการการเคลื่อนไหว 2 คน" in r.stdout and "ทางเดินหายใจเรื้อรัง 2 คน" in r.stdout, r.stdout; ok("totals")
r = run("--send"); assert r.returncode == 0, r.stderr
path, auth, p = got.pop(); assert path == "/rest/v1/rpc/prb_frail_sync_v310" and auth == "Bearer made-up-key"
by = lambda c: {x["pid"] for x in p["rows"] if x["code"] == c}
assert by("pregnant_t3") == {1, 2, 3, 6, 7, 9}, by("pregnant_t3"); ok("week 28 to 42; LMP first, else EDC; delivered, type 2 and too early are out; who reaches it soon is sent with the day")
preg = {x["pid"]: (x["from"], x["to"]) for x in p["rows"] if x["code"] == "pregnant_t3"}
assert preg[1] == (day(0), day(98)) and preg[3] == (day(-98), day(0)) and preg[2][0] == day(1) and preg[6] == (day(0), day(98)) and preg[7] == (day(-4), day(94)); ok("196 and 294 days")
assert by("mobility_disab") == {11, 22}; ok("physical disability once; types 1 and 3 only")
assert by("resp_chronic") == {13, 14}; ok("J44 and J45 that are not discharged; J46, dead and house 0 are out")
assert p["codes"] == ["pregnant_t3", "mobility_disab", "resp_chronic"] and {k for x in p["rows"] for k in x} == {"pid", "code", "from", "to"}; ok("no name and no diagnosis code is sent")
run("--send", "--cardio"); p = got.pop()[2]; assert by("cardio_stroke") == {17, 19}; ok("tenth group only when asked: I20-I25, I50, I60-I69")
script[:] = [(400, '{"message":"FRAIL_TOO_MANY_GONE 9 of 10"}')]; r = run("--send"); assert r.returncode == 2 and "FRAIL_TOO_MANY_GONE 9 of 10" in r.stderr; ok("a refusal is told")
r = run("--send", SUPABASE_URL="http://example.com"); assert r.returncode == 2; got.clear(); ok("only the right kind of address")
r = run(JHCIS_DB_PASS="x"); assert r.returncode == 2 and "รหัส" in r.stderr; ok("no database")
