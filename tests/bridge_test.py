"""Offline integration test. No speaker, login credentials or external network."""
import sys
import tempfile
import threading
import urllib.request as web
from pathlib import Path
from urllib.error import HTTPError

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))
import app


def run():
    with tempfile.TemporaryDirectory() as tmp:
        app.insights.STATE = Path(tmp)
        app.insights.init()
        with app.ThreadingHTTPServer(("127.0.0.1", 0), app.Handler) as server:
            threading.Thread(target=server.serve_forever, daemon=True).start()
            base = "http://127.0.0.1:%s" % server.server_port

            def status(path, key="", origin=None):
                headers = {"Content-Type": "application/json", "X-Home-Key": key}
                if origin:
                    headers["Origin"] = origin
                try:
                    with web.urlopen(web.Request(base+path,b"{}",headers),timeout=3) as res:
                        return res.status
                except HTTPError as err:
                    return err.code

            try:
                for asset in ["", *app.ASSETS]:
                    with web.urlopen(base+"/home/"+asset) as response:
                        assert response.read() == (app.PUBLIC/(asset or "index.html")).read_bytes()
                assert status("/internal/setup") == 403
                assert status("/internal/setup","bad") == 403
                assert status("/internal/setup",app.BRIDGE_KEY) == 200
                assert status("/internal/setup",app.BRIDGE_KEY,"https://example.org") == 400
                assert status("/home/api/init") == 400
                assert status("/home/../backend/app.py") == 400
            finally:
                server.shutdown()
    print("HTTP assets and internal authentication passed")


if __name__ == "__main__":
    run()
