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

            def status(path, origin=None):
                headers = {"Content-Type": "application/json"}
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
                assert status("/internal/setup") == 400
                assert not app.insights.enabled()
                sent=[]
                def mi(path,payload):
                    sent.append(payload)
                    return {"saved":True}
                app.publish(mi,{},True)
                assert sent[0]["profile"]["roles"]
                app.publish(mi,{},False)
                assert sent[1]["profile"] is None
                event={"key":"event-1","at":1700000000000,"op":"route","data":{"route":"music"}}
                def queue(path,payload):
                    return {"events":[] if payload["ack"] else [event]}
                app.pull(queue,{})
                app.pull(queue,{})
                with app.insights.db() as c:
                    assert c.execute("select sum(n) from routes").fetchone()[0]==1
                assert status("/home/api/init") == 400
                assert status("/home/../backend/app.py") == 400
            finally:
                server.shutdown()
    print("HTTP assets and one-way sync passed")


if __name__ == "__main__":
    run()
