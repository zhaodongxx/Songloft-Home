"""Install the bundled plugin on a fresh host. Never update an existing MIoT install."""
import json
import os
import secrets
import time
import urllib.request
import zipfile
from pathlib import Path

BASE = "http://songloft:58091/api/v1/"

def request(path, token="", data=None, mime="application/json"):
    req = urllib.request.Request(BASE+path, data=data, headers={
        "Authorization":"Bearer "+token, "Content-Type":mime})
    with urllib.request.urlopen(req, timeout=50) as resp:
        return json.load(resp)

def wait_for(fn, attempts=45):
    for i in range(attempts):
        try:
            return fn()
        except OSError:
            if i == attempts-1:
                raise
            time.sleep(2)

def install(package):
    with zipfile.ZipFile(package) as bundle:
        manifest = json.loads(bundle.read("plugin.json"))
        if manifest["entryPath"] != "miot":
            raise ValueError("请使用发布包内的 miot.jsplugin.zip")
    wait_for(lambda: request("version"))
    auth = dict(username=os.environ["ADMIN_USERNAME"],password=os.environ["ADMIN_PASSWORD"])
    token = request("auth/login",data=json.dumps(auth).encode())["access_token"]
    def current():
        plugins = request("jsplugins",token)["plugins"]
        return next((p for p in plugins if p["entry_path"]=="miot"), None)
    existing = current()
    if existing is None:
        boundary = secrets.token_hex(24)
        head = ('--'+boundary+'\r\nContent-Disposition: form-data; name="file"; filename="miot.jsplugin.zip"\r\n'
                'Content-Type: application/zip\r\n\r\n')
        data = head.encode()+package.read_bytes()+('\r\n--'+boundary+'--\r\n').encode()
        result = request("jsplugins/upload",token,data,"multipart/form-data; boundary="+boundary)
        if result.get("success") != 1 or result.get("failed"):
            raise RuntimeError("上传失败，请在 Songloft 插件管理中检查安装结果和版本。")
        existing = current()
    if not existing or any(existing[k]!=manifest[k] for k in ("name","version")):
        raise RuntimeError("插件版本不符，未自动覆盖。请先备份，再在插件管理中安装本次配套版本。")
    def probe():
        result = request("jsplugin/miot/api/config",token)
        if not isinstance(result,dict) or result.get("success") is False:
            raise OSError("请在 Songloft 中手动启用家庭音箱插件")
    wait_for(probe, 10)
    print("MIoT ready",manifest["version"])

if __name__ == "__main__":
    install(Path("/miot.jsplugin.zip"))
