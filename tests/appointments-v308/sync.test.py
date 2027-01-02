"""The sender with a made-up JHCIS database and a made-up Cloud. Never points at a real one.

TEST_MYSQL_SOCKET=<socket of a throwaway MySQL/MariaDB, root without password> TEST_MYSQL_PORT=<its port on 127.0.0.1> python3 tests/appointments-v308/sync.test.py
"""
import json, os, subprocess, sys, threading
from datetime import datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
import pymysql

TOOL = Path(__file__).resolve().parents[2] / "tools/appointment-sync/appointment_sync.py"
today = datetime.now(timezone(timedelta(hours=7))).date()
day = lambda n: (today + timedelta(days=n)).isoformat()
db = pymysql.connect(unix_socket=os.environ["TEST_MYSQL_SOCKET"], user="root", charset="utf8", autocommit=True)
q = db.cursor()
assert not {"jhcisdb", "jreportdb"} & {r[0] for r in (q.execute("SHOW DATABASES"), q.fetchall())[1]}, "not a throwaway database"
PW = "test-only-password"
for s in ["CREATE DATABASE jhcisdb CHARACTER SET utf8", "CREATE DATABASE jreportdb CHARACTER SET utf8", "USE jhcisdb",
          "CREATE TABLE visit(pcucode varchar(5),visitno int,visitdate date,pcucodeperson varchar(5),pid int,flagservice varchar(2),PRIMARY KEY(pcucode,visitno))",
          "CREATE TABLE visitdiagappoint(pcucode varchar(5),visitno int,diagcode varchar(7),appodate date,appotype char(1),comment varchar(255),PRIMARY KEY(pcucode,visitno,diagcode,appodate))",
          "CREATE TABLE visitepiappoint(pcucodeperson varchar(5),pid int,vaccinecode varchar(10),dateappoint date,PRIMARY KEY(pcucodeperson,pid,vaccinecode,dateappoint))",
          f"CREATE USER 'reader'@'127.0.0.1' IDENTIFIED BY '{PW}'", "GRANT SELECT ON jhcisdb.* TO 'reader'@'127.0.0.1'", "GRANT SELECT ON jreportdb.* TO 'reader'@'127.0.0.1'"]:
    q.execute(s)
V = [(1, -40, 1, None), (2, -40, 2, ""), (3, -40, 3, "01"), (4, -40, 4, "99"), (5, -3, 2, None), (6, -2, 3, "99"), (7, -9, 5, None), (8, -40, 6, None), (9, -40, 7, None), (10, 0, 7, None)]
q.executemany("INSERT INTO visit VALUES('06116',%s,%s,'06116',%s,%s)", [(n, day(d), p, f) for n, d, p, f in V])
q.execute("INSERT INTO visit VALUES('06116',50,%s,'99999',1,NULL)", (day(-40),))
A = [(1, "E119", 1, "1"), (1, "I10", 1, "6"), (2, "I10", -5, "4"), (3, "E119", -4, "1"), (4, "I10", 2, "1"), (5, "Z00", 60, "1"), (7, "I10", 3, None), (8, "B24", 4, "9"), (9, "I10", 0, "5"), (50, "I10", 1, "1"), (1, "Z48", 6, "3")]
q.executemany("INSERT INTO visitdiagappoint VALUES('06116',%s,%s,%s,%s,'SECRET REMARK')", [(n, c, day(d), t) for n, c, d, t in A])
q.executemany("INSERT INTO visitepiappoint VALUES('06116',%s,%s,%s)", [(1, "J11", day(1)), (20, "dtp4", day(7)), (20, "OPV4", day(7)), (21, "MMR2", day(8))])

got, script = [], []
class Cloud(BaseHTTPRequestHandler):
    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        got.append((self.path, self.headers["Authorization"], body["p"]))
        code, text = script.pop(0) if script else (200, '{"sent":1,"kept":1,"gone":0}')
        if code == 0:
            self.connection.close(); return
        self.send_response(code); self.end_headers(); self.wfile.write(text.encode())
    def log_message(self, *a): pass
cloud = HTTPServer(("127.0.0.1", 0), Cloud); threading.Thread(target=cloud.serve_forever, daemon=True).start()
base = {**os.environ, "JHCIS_DB_HOST": "127.0.0.1", "JHCIS_DB_PORT": os.environ["TEST_MYSQL_PORT"], "JHCIS_DB_USER": "reader", "JHCIS_DB_PASS": PW, "JHCIS_PCUCODE": "06116",
        "SUPABASE_URL": f"http://127.0.0.1:{cloud.server_port}", "SUPABASE_SERVICE_ROLE_KEY": "made-up-key", "NO_PROXY": "127.0.0.1", "no_proxy": "127.0.0.1"}
def run(*args, **env):
    r = subprocess.run([sys.executable, str(TOOL), *args], env={**base, **env}, capture_output=True, text=True, encoding="utf-8", timeout=60)
    assert "Traceback" not in r.stderr, r.stderr
    assert not any(x in r.stdout + r.stderr for x in ("made-up-key", PW, "SECRET", "E119", "B24"))
    return r
ok = lambda n: print("ok  ", n)

r = run(); assert r.returncode == 0 and "ยังไม่ส่ง" in r.stdout and not got, r.stderr; ok("without --send nothing is sent")
r = run("--send"); assert r.returncode == 0, r.stderr
path, auth, p = got.pop(); assert path == "/rest/v1/rpc/prb_appt_sync_v308" and auth == "Bearer made-up-key"
rows = {(x["pid"], x["date"]): x for x in p["rows"]}
assert rows[1, day(1)]["kinds"] == ["a1_medicine", "a6_bp", "b_vaccine"] and len(rows) == len(p["rows"]); ok("several kinds on one day are one appointment")
assert set(rows) == {(1, day(1)), (1, day(6)), (2, day(-5)), (3, day(-4)), (5, day(3)), (6, day(4)), (7, day(0)), (20, day(7)), (21, day(8))}, set(rows); ok("void visits, far days and people of other units are left out")
assert [rows[k]["status"] for k in [(2, day(-5)), (3, day(-4)), (7, day(0)), (5, day(3))]] == ["attended", "booked", "attended", "booked"]; ok("came = a visit on the day or after it; a void visit does not count, one before the day neither")
assert rows[6, day(4)]["kinds"] == [] and {k for x in p["rows"] for k in x} == {"ref", "pid", "date", "kinds", "status"}; ok("no diagnosis, remark or name is sent")
assert len({x["ref"] for x in p["rows"]}) == len(rows) and (p["from"], p["to"]) == (day(-20), day(30))

q.execute("CREATE TABLE jreportdb.reportjhcis_appointment_cancellations(pcucode varchar(10),appointment_type varchar(10),pid int,appointment_date date,source_visitno bigint,source_code varchar(30),status varchar(10))")
q.executemany("INSERT INTO jreportdb.reportjhcis_appointment_cancellations VALUES('06116',%s,%s,%s,%s,%s,%s)", [("general", 1, day(6), 1, "Z48", "cancelled"), ("epi", 20, day(7), None, "DTP4", "cancelled"), ("general", 5, day(3), 7, "I10", "restored")])
q.execute("REVOKE SELECT ON jreportdb.* FROM 'reader'@'127.0.0.1'")
r = run("--send"); assert r.returncode == 2 and not got and "1142" in r.stderr, r.stderr; ok("cancellations that cannot be read stop the sending")
q.execute("GRANT SELECT ON jreportdb.reportjhcis_appointment_cancellations TO 'reader'@'127.0.0.1'")
r = run("--send"); rows = {(x["pid"], x["date"]) for x in got.pop()[2]["rows"]}; assert (1, day(6)) not in rows and {(20, day(7)), (5, day(3))} <= rows; ok("cancelled in J-REPORT is left out, restored is back, the other vaccine of that day stays")

script[:] = [(0, ""), (200, '{"sent":8,"kept":8,"gone":0}')]; r = run("--send"); assert r.returncode == 0 and len(got) == 2 and got[0][2] == got[1][2]; got.clear(); ok("a lost connection is tried again with the same data")
script[:] = [(0, ""), (400, '{"message":"APPT_OLDER_THAN_LAST"}')]; r = run("--send"); assert r.returncode == 0 and "ส่งถึงแล้ว" in r.stdout; got.clear(); ok("only the answer was lost: counted as sent")
for answer, want in [((400, '{"message":"APPT_TOO_MANY_GONE 30 of 40","details":"SECRET"}'), "APPT_TOO_MANY_GONE 30 of 40"), ((401, '{"message":"made-up-key bad"}'), "HTTP 401"), ((400, '{"message":"APPT_OFF"}'), "APPT_OFF")]:
    script[:] = [answer]; r = run("--send"); assert r.returncode == 2 and want in r.stderr and len(got) == 1, r.stderr; got.clear()
ok("a refusal is said with its reason and not repeated")
assert run("--send", SUPABASE_URL="https://example.com").returncode == 2 and run("--send", SUPABASE_SERVICE_ROLE_KEY="").returncode == 2 and run("--send", JHCIS_DB_PASS="wrong").returncode == 2 and not got; ok("wrong address, missing key or wrong password: nothing is sent")
if os.environ.get("SAVE_PAYLOAD"):
    run("--send"); Path(os.environ["SAVE_PAYLOAD"]).write_text(json.dumps(got.pop()[2]))
q.execute("DELETE FROM jhcisdb.visitdiagappoint"); q.execute("DELETE FROM jhcisdb.visitepiappoint")
r = run("--send"); assert r.returncode == 2 and not got; ok("an empty read is not sent")
q.execute("DROP DATABASE jhcisdb"); q.execute("DROP DATABASE jreportdb"); q.execute("DROP USER 'reader'@'127.0.0.1'")
