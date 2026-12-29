"""Play the campaign as both sides through the app's own actions, in headless Edge or Chrome.

python tools/play/run_play.py --to 111 [--seed 1] [--load gt40.json] [--eval JS] [--out DIR]
Saves go to DIR (gt10.json, ..., last.json). Prints one line for each Operations Stage, then what the app refused or got wrong.
"""
import argparse
import http.server
import json
import subprocess
import sys
import tempfile
import threading
import urllib.parse
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "tools"))
BROWSERS = [r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe", r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
            r"C:\Program Files\Google\Chrome\Application\chrome.exe"]
ap = argparse.ArgumentParser()
ap.add_argument("--to", type=int, default=1); ap.add_argument("--ops", type=int, default=3); ap.add_argument("--seed", type=int, default=1)
ap.add_argument("--load", default=""); ap.add_argument("--eval", default=""); ap.add_argument("--out", default=str(Path(tempfile.gettempdir()) / "cna-play"))
ap.add_argument("--skip", default="", help="player modules to leave out, e.g. land,air"); ap.add_argument("--ui", action="store_true", help="open the app itself with the games of --load and visit every page"); ap.add_argument("--quiet", action="store_true"); ap.add_argument("--minutes", type=float, default=120)
a = ap.parse_args(); out = Path(a.out); out.mkdir(parents=True, exist_ok=True); done = threading.Event()
sys.stdout.reconfigure(encoding="utf-8")


class H(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *x, **k):
        super().__init__(*x, directory=str(ROOT), **k)

    def log_message(self, *x):
        pass

    def end_headers(self):
        self.send_header("Cache-Control", "no-store"); super().end_headers()

    def do_GET(self):
        if self.path.startswith("/saves/"):
            body = (Path(a.load) if a.ui else out / Path(self.path).name).read_bytes(); self.send_response(200); self.end_headers(); self.wfile.write(body)
        else:
            super().do_GET()

    def do_POST(self):
        body = self.rfile.read(int(self.headers.get("Content-Length", 0))); self.send_response(204); self.end_headers()
        if self.path.startswith("/save/"):
            (out / f"{Path(self.path).name}.json").write_bytes(body)
        elif self.path == "/log" and (not a.quiet or not body.startswith(b"GT ")):
            print(body.decode("utf-8"), flush=True)
        elif self.path == "/done":
            done.set()


exe = next((b for b in BROWSERS if Path(b).exists()), None) or sys.exit("No Edge or Chrome found.")
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), H); threading.Thread(target=srv.serve_forever, daemon=True).start()
url = f"http://127.0.0.1:{srv.server_port}/tools/play/{'ui' if a.ui else 'play'}.html?" + urllib.parse.urlencode({"to": a.to, "ops": a.ops, "seed": a.seed, "load": "game" if a.ui else a.load, "eval": a.eval, "skip": a.skip})
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as prof:
    p = subprocess.Popen([exe, "--headless", "--disable-gpu", "--js-flags=--max-old-space-size=4096", f"--user-data-dir={prof}", "--remote-debugging-port=0", url], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    ok = done.wait(a.minutes * 60); p.terminate()
if not ok:
    sys.exit("Timed out")
x = json.loads((out / ("ui.json" if a.ui else "last.json")).read_text(encoding="utf-8")); rank = ["throw", "check", "stop", "illegal", "unknown", "due", "wish"]
print("\nPlayed:", ", ".join(f"{k} {v}" for k, v in sorted(x["stats"].items(), key=lambda kv: -kv[1])))
for f in sorted(x["found"].values(), key=lambda f: (rank.index(f["kind"]), -f["n"])):
    print(f'{f["kind"]:8}{f["n"]:5}x {f["side"]} {f["first"]}-{f["last"]} [{f["what"]}] {f["text"]}' + (f'  << {f["more"]}' if f.get("more") and f["kind"] in ("throw", "check") else ""))
