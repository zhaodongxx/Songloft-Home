"""CI only. Run inside the new Home container against an empty Songloft."""
import json
import os
from urllib.request import Request, urlopen

def call(path,data,cookie=""):
    req=Request("http://127.0.0.1:58193/home/api/"+path, json.dumps(data).encode(),
                {"X-Home":"1","Content-Type":"application/json","Cookie":cookie})
    with urlopen(req,timeout=45) as r:
        return json.load(r), r.headers.get("Set-Cookie","").split(";")[0]

_,cookie=call("login",{"password":os.environ["ADMIN_PASSWORD"]})
assert cookie.startswith("loft=")
data,_=call("init",{},cookie)
assert data["devices"]==[] and not data["publishing"]
call("logout",{},cookie)
print("Fresh login, device list and logout passed")
