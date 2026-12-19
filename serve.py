"""Local web server for the game. It tells the browser not to keep old copies,
so an updated file is always used. Run Play.cmd, or: uv run --no-project serve.py"""
import http.server
import sys
import webbrowser
from functools import partial
from pathlib import Path


class Handler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, *args):
        pass  # Keep the window quiet.


if __name__ == "__main__":
    numbers = [a for a in sys.argv[1:] if a.isdigit()]
    port = int(numbers[0]) if numbers else 8094
    folder = str(Path(__file__).parent)
    server = http.server.ThreadingHTTPServer(("127.0.0.1", port), partial(Handler, directory=folder))
    print(f"Night Skate is running at http://127.0.0.1:{port}  (Ctrl+C stops it)")
    if "--quiet" not in sys.argv:
        webbrowser.open(f"http://127.0.0.1:{port}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
