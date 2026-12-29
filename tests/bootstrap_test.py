import os
import sys
import tempfile
import zipfile
from pathlib import Path

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"deploy"))
import bootstrap

def run():
    os.environ.update(ADMIN_USERNAME="admin",ADMIN_PASSWORD="test-only")
    plugin = {"entry_path":"miot","version":"1","name":"Home"}
    installed = []
    calls = []
    def fake(path,token="",data=None,mime=""):
        calls.append(path)
        if path=="version": return {}
        if path=="auth/login": return {"access_token":"session"}
        assert token=="session"
        if path=="jsplugins": return {"plugins":installed}
        if path=="jsplugins/upload":
            assert b"miot.jsplugin.zip" in data and "multipart" in mime
            if reject: return {"success":0,"failed":1}
            installed.append(plugin)
            return {"success":1,"failed":0}
        assert path=="jsplugin/miot/api/config"
        return {"success":True}
    bootstrap.request=fake
    with tempfile.TemporaryDirectory() as tmp:
        p=Path(tmp)/"plugin.zip"
        with zipfile.ZipFile(p,"w") as z:
            z.writestr("plugin.json",'{"entryPath":"miot","name":"Home","version":"1"}')
        reject=True
        try: bootstrap.install(p)
        except RuntimeError: pass
        else: raise AssertionError("failed upload ignored")
        reject=False
        bootstrap.install(p)
        bootstrap.install(p)
        plugin["version"]="old"
        try: bootstrap.install(p)
        except RuntimeError: pass
        else: raise AssertionError("existing plugin overwritten")
        assert calls.count("jsplugins/upload")==2
        print("Bootstrap checks passed")

run()
