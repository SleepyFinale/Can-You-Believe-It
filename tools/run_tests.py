"""Run the engine tests in headless Edge or Chrome. Exit code 1 if any fail."""
import html
import re
import subprocess
import sys
import tempfile
from pathlib import Path

PAGE = (Path(__file__).resolve().parent.parent / "app" / "tests.html").as_uri()
BROWSERS = [r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
            r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
            r"C:\Program Files\Google\Chrome\Application\chrome.exe"]
exe = next((b for b in BROWSERS if Path(b).exists()), None)
if not exe:
    sys.exit("No Edge or Chrome found. Open app/tests.html in a browser instead.")
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as profile:
    dom = subprocess.run([exe, "--headless", "--disable-gpu", f"--user-data-dir={profile}", "--dump-dom", PAGE],
                         capture_output=True, text=True, encoding="utf-8", timeout=90).stdout
sys.stdout.reconfigure(encoding="utf-8")
for item in re.findall(r"<li[^>]*>(.*?)</li>", dom, re.S):
    if item.startswith("FAIL") or "-v" in sys.argv:
        print(html.unescape(item))
summary = re.search(r'<h1 id="sum">(.*?)</h1>', dom)
print(summary.group(1) if summary else "The test page did not load")
sys.exit(0 if "<title>PASSED</title>" in dom else 1)
