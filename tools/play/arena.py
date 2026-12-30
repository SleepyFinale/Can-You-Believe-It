"""Play many games between computer players at once, in headless Edge or Chrome, one game to a thread.

python tools/play/arena.py --cw strong --ax simple --seeds 1-8 [--scenario italian-campaign] [--to 20] [--threads 16] [--out results.jsonl]
A player is "simple" (the old scripted one), "strong", or "strong:{...}" with settings as JSON that replace the tuned ones.
Every line of the output file is one game.
"""
import argparse
import http.server
import json
import subprocess
import sys
import tempfile
import threading
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
BROWSERS = [r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe", r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
            r"C:\Program Files\Google\Chrome\Application\chrome.exe"]


def play(jobs, threads=16, minutes=60.0, on_result=None, on_log=None):
    """Play the jobs and return their results in the order of the jobs. Each job is a dict for P.match in app/computer/computer.js."""
    jobs = [{**j, "n": i} for i, j in enumerate(jobs)]
    results, done = [None] * len(jobs), threading.Event()

    class H(http.server.SimpleHTTPRequestHandler):
        def __init__(self, *x, **k):
            super().__init__(*x, directory=str(ROOT), **k)

        def log_message(self, *x):
            pass

        def end_headers(self):
            self.send_header("Cache-Control", "no-store")
            super().end_headers()

        def do_GET(self):
            if self.path == "/jobs":
                body = json.dumps({"jobs": jobs, "threads": threads}).encode()
                self.send_response(200)
                self.end_headers()
                self.wfile.write(body)
            else:
                super().do_GET()

        def do_POST(self):
            body = self.rfile.read(int(self.headers.get("Content-Length", 0))).decode("utf-8")
            self.send_response(204)
            self.end_headers()
            if self.path == "/result":
                x = json.loads(body)
                results[x["job"]["n"]] = {"job": x["job"], **x["out"]}
                if on_result:
                    on_result(results[x["job"]["n"]])
            elif self.path == "/log" and on_log:
                on_log(body)
            elif self.path == "/done":
                done.set()

    exe = next((b for b in BROWSERS if Path(b).exists()), None) or sys.exit("No Edge or Chrome found.")
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), H)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as prof:
        p = subprocess.Popen([exe, "--headless", "--disable-gpu", "--js-flags=--max-old-space-size=4096", f"--user-data-dir={prof}", "--remote-debugging-port=0",
                              f"http://127.0.0.1:{srv.server_port}/tools/play/arena.html"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        done.wait(minutes * 60)
        p.terminate()
        p.wait(20)
    srv.shutdown()
    return results


def player(text):
    name, _, rest = text.partition(":")
    return {"name": name, "set": json.loads(rest) if rest else {}}


def seeds(text):
    out = []
    for part in text.split(","):
        a, _, b = part.partition("-")
        out += range(int(a), int(b or a) + 1)
    return out


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--cw", default="strong")
    ap.add_argument("--ax", default="simple")
    ap.add_argument("--seeds", default="1-4")
    ap.add_argument("--scenario", default="italian-campaign")
    ap.add_argument("--to", type=int, default=0, help="stop after this Game-Turn; 0 plays the scenario to its end")
    ap.add_argument("--threads", type=int, default=16)
    ap.add_argument("--minutes", type=float, default=30)
    ap.add_argument("--diary", action="store_true", help="print what happened")
    ap.add_argument("--out", default="")
    a = ap.parse_args()
    sys.stdout.reconfigure(encoding="utf-8")
    jobs = [{"cw": player(a.cw), "ax": player(a.ax), "seed": s, "scenario": a.scenario, "to": a.to, "diary": a.diary} for s in seeds(a.seeds)]

    def show(r):
        if r.get("error"):
            print("ERROR", r["error"], flush=True)
            return
        print(f'seed {r["job"]["seed"]}: margin {r["margin"]:+.0f} (cw {r["cw"]:.0f}, ax {r["ax"]:.0f}) {r["verdict"]}; TOE left cw {r["toe"]["cw"]:.0f} ax {r["toe"]["ax"]:.0f}; {r["seconds"]:.0f}s; {r["note"]}', flush=True)
        for line in r.get("diary") or []:
            print("   ", line)

    res = play(jobs, a.threads, a.minutes, show, lambda t: print(t, flush=True))
    ok = [r for r in res if r and not r.get("error")]
    if a.out:
        with open(a.out, "a", encoding="utf-8") as f:
            f.writelines(json.dumps(r) + "\n" for r in ok)
    if ok:
        m = [r["margin"] for r in ok]
        mean = sum(m) / len(m)
        sd = (sum((x - mean) ** 2 for x in m) / max(1, len(m) - 1)) ** 0.5
        print(f"{len(ok)} of {len(jobs)} games. Mean margin for the Commonwealth {mean:+.1f} (standard error {sd / len(m) ** 0.5:.1f})")
