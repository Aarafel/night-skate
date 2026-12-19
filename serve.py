"""Local web server for the game. It tells the browser not to keep old copies,
so an updated file is always used. Run Play.cmd, or: uv run --no-project serve.py"""
import http.server
import os
import subprocess
import sys
import tempfile
import webbrowser
from functools import partial
from pathlib import Path


class Handler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, *args):
        pass  # Keep the window quiet.


def open_game(url):
    """Open the game on the fast graphics card. Laptops with two cards often give the
    browser the slow one. The setting only works in a new browser, so the game gets its
    own window and its own profile folder. Without Chrome or Edge, use the normal browser."""
    places = [os.environ.get(name, "") for name in ("ProgramFiles", "ProgramFiles(x86)", "LocalAppData")]
    for browser in ("Google/Chrome/Application/chrome.exe", "Microsoft/Edge/Application/msedge.exe"):
        for place in places:
            program = Path(place, browser)
            if place and program.exists():
                profile = Path(tempfile.gettempdir(), "night-skate-browser")
                subprocess.Popen([
                    str(program), "--force_high_performance_gpu", f"--user-data-dir={profile}",
                    "--no-first-run", "--no-default-browser-check", "--start-maximized", f"--app={url}",
                ])
                return
    webbrowser.open(url)


if __name__ == "__main__":
    numbers = [a for a in sys.argv[1:] if a.isdigit()]
    port = int(numbers[0]) if numbers else 8094
    folder = str(Path(__file__).parent)
    server = http.server.ThreadingHTTPServer(("127.0.0.1", port), partial(Handler, directory=folder))
    print(f"Night Skate is running at http://127.0.0.1:{port}  (Ctrl+C stops it)")
    if "--quiet" not in sys.argv:
        open_game(f"http://127.0.0.1:{port}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
