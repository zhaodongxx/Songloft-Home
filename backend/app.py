import json
import os
import re
import secrets
import shutil
import threading
import time
import urllib.error as err
import urllib.parse as url
import urllib.request as web
from http.cookies import SimpleCookie
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import insights
import media

ROOT = Path(os.getenv("MUSIC_ROOT", "/var/lib/songloft/music")).resolve()
BASE = os.getenv("SONGLOFT_URL","http://127.0.0.1:58091").rstrip("/") + "/api/v1/"
PUBLIC = Path(__file__).resolve().parent.parent / "frontend"
ASSETS = {"index.html":"text/html","app.webmanifest":"application/manifest+json",
          "home.js":"text/javascript","family.js":"text/javascript","style.css":"text/css",
          "mark.svg":"image/svg+xml","land.svg":"image/svg+xml"}
MI = "jsplugin/miot/api/"
lock = threading.RLock()
sessions = {}
attempts = {}


def check(test, msg="参数不正确"):
    if not test:
        raise ValueError(msg)


def safe(name):
    check(
        isinstance(name, str)
        and 0 < len(name.encode()) < 220
        and not re.search(r"[/\\:\x00-\x1f]|^\.", name)
        and name.strip() == name,
        "请修改文件或目录名称",
    )
    return name


def folder(name):
    p = ROOT / safe(name)
    check(not p.is_symlink() and p.resolve().parent == ROOT)
    return p


def request(path, token="", body=None, method=None):
    req = web.Request(
        BASE + path,
        None if body is None else json.dumps(body).encode(),
        {"Authorization": "Bearer " + token, "Content-Type": "application/json"},
        method=method,
    )
    with web.urlopen(req, timeout=35) as r:
        x = json.loads(r.read() or "{}")
    if path.startswith(MI) and isinstance(x, dict) and "success" in x:
        check(
            x["success"], str(x.get("detail") or x.get("error") or "插件未响应")[:150]
        )
        return x.get("data")
    return x


def file_for(song):
    p = Path(song["file_path"] or "")
    if not p.is_absolute():
        p = ROOT / p
    check(
        p.resolve().is_relative_to(ROOT) and p.is_file() and not p.is_symlink(),
        "只支持本地音频",
    )
    check(p.suffix.lower() in AUDIO)
    return p


AUDIO = {
    ".mp3",
    ".m4a",
    ".aac",
    ".flac",
    ".wav",
    ".ogg",
    ".opus",
    ".wma",
    ".ape",
    ".m4b",
    ".aiff",
}


def upload(h, q, n, api):
    p = folder("音频")
    name = safe(q["name"])
    check(Path(name).suffix.lower() in AUDIO | media.VIDEO, "暂不支持该格式")
    uid = q["key"]
    check(re.fullmatch("[0-9a-f]{64}", uid))
    spool = ROOT / ".home-parts"
    check(not spool.is_symlink())
    spool.mkdir(exist_ok=True, mode=0o700)
    tmp = spool / (uid + ".part")
    check(not tmp.is_symlink())
    if media.jobs.get(uid, {}).get("busy"):
        return dict(offset=int(q["size"]))

    def publish():
        if not p.exists():
            p.mkdir(mode=0o750)
            os.chmod(p, 0o2770)
        check(p.resolve().parent == ROOT and not p.is_symlink())
        media.submit(tmp, p, name, uid, api)

    with lock:
        offset = tmp.stat().st_size if tmp.exists() else 0
        if q.get("probe"):
            if offset == int(q["size"]) and offset:
                publish()
            return dict(offset=offset)
        total = int(q["size"])
        check(
            0 < n <= 4194304
            and int(q["offset"]) == offset
            and offset + n <= total <= 4294967296,
            "文件大小或分片位置不正确",
        )
        check(shutil.disk_usage(ROOT).free > 1073741824 + n, "磁盘余量不足")
        chunk = h.rfile.read(n)
        check(len(chunk) == n)
        with tmp.open("ab") as f:
            f.write(chunk)
        if offset + n == total:
            publish()
        return dict(offset=offset + n)


def combine_status(local, device):
    p = dict(local)
    state = device.get("state", "unknown")
    if device.get("volume") is not None:
        p["volume"] = device["volume"]
    local_state = device.get("local", p.get("state"))
    if state == "unknown":
        p["unconfirmed"] = True
        return p
    song = p.get("current_song")
    if state in ("playing", "paused"):
        external = (
            not song
            or local_state not in ("playing", "paused")
            or (state == "playing" and local_state == "paused")
        )
        if not external and device.get("duration") and p.get("duration"):
            expected = p["duration"] / max(0.25, p.get("speed") or 1)
            # A stream resumed with seek may legitimately be shorter.
            external = device["duration"] > expected + 6 or (
                device["duration"] + 6 < expected
                and abs(
                    (p.get("position") or 0)
                    - (device.get("position") or 0) * (p.get("speed") or 1)
                )
                < 3
            )
        if external:
            p.update(
                native=True,
                current_song=dict(
                    title=device.get("title") or "音箱正在播放的内容",
                    artist=device.get("artist") or "小米未提供更多曲目信息",
                ),
                duration=device.get("duration", 0),
                position=device.get("position", 0),
            )
        p.update(state=state, is_playing=state == "playing")
    elif state == "stopped":
        p.update(state=state, is_playing=False)
        if local_state != "paused":
            p.pop("current_song", None)
    return p


sync_lock = threading.RLock()


def pull(mi,device):
    with sync_lock:
        ack=None
        for _ in range(11):
            result=mi("family",dict(**device,op="pullEvents",ack=ack))
            check(isinstance(result.get("events"),list),"需要家庭插件 110 或更新版本")
            events=result["events"]
            if not events:
                return
            insights.ingest(events)
            ack=events[-1]["key"]


def publish(mi, device, enabled):
    result=mi("family",dict(**device,op="publishProfile",profile=insights.profile() if enabled else None))
    check(result.get("saved") is True,"请安装当前 Home 发布包中的配套插件")


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def send(self, value, status=200, cookie=None):
        data = json.dumps(value, ensure_ascii=False).encode()
        self.send_response(status)
        if cookie:
            self.send_header(
                "Set-Cookie",
                "loft="
                + cookie
                + "; Path=/home/; Secure; HttpOnly; SameSite=Strict; Max-Age="
                + ("604800" if cookie != "-" else "0"),
            )
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_POST(self):
        try:
            self.run()
        except err.HTTPError as e:
            try:
                x = json.load(e)
                msg = x.get("detail") or x.get("error")
            except Exception:
                msg = None
            self.send(
                {
                    "error": "请重新登录或核对密码"
                    if e.code == 401
                    else str(msg or "服务请求失败")[:120]
                },
                e.code,
            )
        except (ValueError, KeyError, TypeError, FileExistsError) as e:
            self.send({"error": str(e)[:160]}, 400)
        except (BrokenPipeError, ConnectionResetError):
            pass
        except Exception as e:
            print(type(e).__name__, flush=True)
            self.send({"error": "暂时无法完成操作，请稍后重试"}, 503)

    do_GET = do_POST

    def run(self):
        r = url.urlsplit(self.path)
        q = dict(url.parse_qsl(r.query))
        n = int(self.headers.get("Content-Length", 0))
        check(0 <= n <= 4194304)
        if self.command == "GET" and r.path.startswith("/home/"):
            name = r.path[6:] or "index.html"
            if name in ASSETS:
                data = (PUBLIC / name).read_bytes()
                self.send_response(200)
                self.send_header("Content-Type", ASSETS[name]+"; charset=utf-8")
                self.send_header("Cache-Control","no-store")
                self.send_header("X-Content-Type-Options","nosniff")
                self.send_header("Content-Security-Policy","default-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'")
                self.send_header("Content-Length",str(len(data)))
                self.end_headers()
                self.wfile.write(data)
                return
        check(r.path.startswith("/home/api/"))
        op = r.path[10:]
        if op not in ("download", "art"):
            check(self.command == "POST" and self.headers.get("X-Home") == "1")
        else:
            check(self.command == "GET")
        b = (
            json.loads(self.rfile.read(n) or b"{}")
            if op not in ("upload", "cover")
            else {}
        )
        jar = SimpleCookie(self.headers.get("Cookie", ""))
        sid = jar["loft"].value if "loft" in jar else ""
        if op == "logout":
            sessions.pop(sid, None)
            return self.send({}, cookie="-")
        if op == "login":
            ip = self.headers.get("X-Real-IP", "local")
            with lock:
                stamp = time.monotonic()
                for key in list(attempts):
                    if attempts[key][-1] < stamp - 60:
                        attempts.pop(key, None)
                recent = [v for v in attempts.get(ip, []) if v > stamp - 60]
                if len(recent) >= 8:
                    return self.send(dict(error="尝试过于频繁，请一分钟后再试"), 429)
                attempts[ip] = recent + [stamp]
            auth = request(
                "auth/login", body=dict(username=os.getenv("SONGLOFT_USER","admin"), password=b["password"])
            )
            attempts.pop(ip, None)
            sid = secrets.token_urlsafe(32)
            for k, x in list(sessions.items()):
                if time.time() > x[1]:
                    sessions.pop(k, None)
            sessions[sid] = [
                auth["access_token"],
                time.time() + min(604800, int(auth.get("expires_in") or 3600)),
            ]
            return self.send({}, cookie=sid)
        if sid not in sessions or time.time() > sessions[sid][1]:
            return self.send({}, 401)

        token = sessions[sid][0]

        def api(path, data=None, method=None):
            return request(path, token, data, method)

        def mi(path, data=None, method=None):
            return api(MI + path, data, method)

        def target():
            pairs = [
                dict(
                    account_id=a["account_id"], device_id=d["deviceID"], name=d["name"]
                )
                for a in mi("mina/devices")
                for d in a["devices"]
                if d.get("managed")
            ]
            return pairs

        if op == "publish":
            on=b.get("enabled")
            check(type(on) is bool)
            with sync_lock:
                devices=target()
                check(devices,"请先添加受管音箱")
                if on:
                    insights.sync(api)
                pull(mi,devices[0])
                publish(mi,devices[0],on)
                with insights.db() as c:
                    c.execute("insert or replace into publishing values(1,?)",(int(on),))
            return self.send(dict(enabled=on))

        if op == "init":
            c = mi("config")
            a = mi("chat/config")
            devices = target()
            warning=""
            with sync_lock:
                active=insights.enabled()
                if devices and active:
                    try:
                        pull(mi,devices[0])
                        insights.sync(api)
                        publish(mi,devices[0],True)
                    except Exception:
                        warning="家庭配置同步失败，请检查插件版本后重新同步"
            policies = {}
            for dev in devices:
                try:
                    policies[dev["device_id"]] = mi("family", dev)["policy"]
                except Exception:
                    pass
            return self.send(
                dict(
                    devices=devices,
                    hostStatus=c.get("server_host_status"),
                    publishing=active, syncWarning=warning,
                    policies=policies,
                    **insights.handle("config", {}),
                    listen=c["conversation_monitor_enabled"],
                    voice=c["voice_command_enabled"],
                    chat=a["enabled"],
                    fallback=a["fallback_enabled"],
                    model=a["model"] or c["ai_config"].get("model"),
                    lists=mi("playlists"),
                    commands=mi("custom-commands")["commands"],
                    free=round(shutil.disk_usage(ROOT).free / 2**30, 1),
                )
            )
        if op in (
            "newtag",
            "retag",
            "prefs",
            "stats",
            "wanted",
            "label",
            "recent",
            "config",
        ):
            result=insights.handle(op,b)
            if op in ("prefs","label","retag"):
                with sync_lock:
                    if insights.enabled():
                        devices=target()
                        if devices:
                            try:
                                publish(mi,devices[0],True)
                            except Exception:
                                raise ValueError("本地已保存，插件同步失败，请到设置重新同步")
            return self.send(result)
        if op == "listening":
            with insights.db() as c:
                plays = {r[0]: r[1] for r in c.execute(
                    "select song,count(*) from plays group by song order by max(stamp) desc"
                )}
                titles = {x["id"]: x["title"] for x in insights.catalog(c)}
            recent = [dict(id=i, title=titles[i]) for i in plays if i in titles][:5]
            scores = {}
            for item in mi("playlists"):
                lid = int(item["id"])
                if item.get("type") == "normal" and not item.get("is_virtual") and 2 < lid < 9007199254740991:
                    ids = api(f"playlists/{lid}/song-ids")["ids"] or []
                    scores[lid] = sum(plays.get(i, 0) for i in ids)
            return self.send(dict(recent=recent, counts=plays, scores=scores))
        if op == "catalog":
            return self.send(insights.sync(api))
        if op == "jobs":
            with insights.db() as c:
                titles = {x["id"]: x["title"] for x in insights.catalog(c)}
                saved = [
                    r[0]
                    for r in c.execute(
                        "select song from uploads order by stamp desc limit 60"
                    )
                ]
            with media.guard:
                jobs = [
                    {**j, "name": titles.get(j.get("track")) or j["name"]}
                    for j in reversed(media.jobs.values())
                    if not j.get("track") or j["track"] in titles
                ]
            present = {j.get("track") for j in jobs}
            jobs.extend(
                dict(name=titles[i], track=i, status="已入库", busy=False)
                for i in saved
                if i in titles and i not in present
            )
            return self.send(jobs)
        if op == "upload":
            return self.send(upload(self, q, n, api))
        if op == "scan":
            p = folder("音频")
            check(p.is_dir())
            # Songloft skips files changed in the last ten seconds.
            newest = max(
                (
                    f.stat().st_mtime
                    for f in p.iterdir()
                    if f.is_file() and not f.is_symlink()
                ),
                default=0,
            )
            time.sleep(max(0, min(11, newest + 10.6 - time.time())))
            return self.send(api("scan", {"paths": [str(p)]}))
        if op == "cover":
            raw = self.rfile.read(n)
            ext = (
                "jpg"
                if raw.startswith(bytes.fromhex("ffd8ff"))
                else "png"
                if raw.startswith(bytes.fromhex("89504e470d0a1a0a"))
                else ""
            )
            check(ext, "仅支持 JPEG 或 PNG 图片")
            boundary = secrets.token_hex(20)
            body = (
                (
                    f'--{boundary}\r\nContent-Disposition: form-data; name="file"; filename="cover.{ext}"\r\nContent-Type: image/{ext if ext == "png" else "jpeg"}\r\n\r\n'
                ).encode()
                + raw
                + f"\r\n--{boundary}--\r\n".encode()
            )
            with web.urlopen(
                web.Request(
                    BASE + "playlists/" + str(int(q["id"])) + "/cover",
                    body,
                    {
                        "Authorization": "Bearer " + sessions[sid][0],
                        "Content-Type": "multipart/form-data; boundary=" + boundary,
                    },
                ),
                timeout=20,
            ) as resp:
                return self.send({"saved": resp.status < 300})
        if op == "scanning":
            return self.send(api("scan/progress"))
        if op == "art":
            resource = (
                ("songs" if q.get("song") else "playlists")
                + "/"
                + str(int(q["id"]))
                + "/cover?w=240"
            )

            class NoRedirect(web.HTTPRedirectHandler):
                def redirect_request(self, *args):
                    return None

            try:
                with web.build_opener(NoRedirect()).open(
                    web.Request(
                        BASE + resource,
                        headers={"Authorization": "Bearer " + sessions[sid][0]},
                    ),
                    timeout=5,
                ) as r:
                    kind = r.headers.get_content_type()
                    data = r.read(4000001)
                    if (
                        kind
                        not in ("image/jpeg", "image/png", "image/webp", "image/gif")
                        or len(data) > 4000000
                    ):
                        raise ValueError()
            except Exception:
                kind = "image/svg+xml"
                data = Path("public/land.svg").read_bytes()
            self.send_response(200)
            self.send_header("Content-Type", kind)
            self.send_header("X-Content-Type-Options", "nosniff")
            self.send_header("Content-Length", str(len(data)))
            self.send_header("Cache-Control", "private, max-age=300")
            self.end_headers()
            self.wfile.write(data)
            return
        if op == "download":
            p = file_for(api("songs/" + str(int(q["id"]))))
            with p.open("rb") as f:
                self.send_response(200)
                self.send_header("Content-Type", "application/octet-stream")
                self.send_header(
                    "Content-Disposition",
                    "attachment; filename*=UTF-8''" + url.quote(p.name),
                )
                self.send_header("Content-Length", str(p.stat().st_size))
                self.send_header("Cache-Control", "private, no-store")
                self.end_headers()
                shutil.copyfileobj(f, self.wfile)
            return
        i = int(b.get("id", 0)) if op != "schedule" else 0
        if op == "songs":
            path = "playlists/%s/songs" % i if i and i != 9007199254740991 else "songs"
            return self.send(
                api(
                    path
                    + "?"
                    + url.urlencode(
                        dict(
                            limit=50,
                            offset=int(b.get("offset", 0)),
                            keyword=b.get("keyword", ""),
                        )
                    )
                )
            )
        if op == "track":
            tracks = insights.sync(api)
            song = next((x for x in tracks if x["id"] == i), None)
            check(song, "本地曲目已变更，请刷新")
            lists = []
            for item in mi("playlists"):
                lid = int(item["id"])
                if (
                    item.get("type") != "normal"
                    or item.get("is_virtual")
                    or not 0 < lid < 9007199254740991
                ):
                    continue
                ids = api(f"playlists/{lid}/song-ids")["ids"] or []
                lists.append(
                    dict(id=lid, name=item["name"], count=len(ids), selected=i in ids)
                )
            tags = list(
                dict.fromkeys(t for x in tracks for t in insights.split(x["tags"]))
            )
            return self.send(dict(song=song, lists=lists, tags=tags))
        if op in ("deleteList", "renameList"):
            check(2 < i < 9007199254740991)
            existing = next(
                (
                    l
                    for l in mi("playlists")
                    if l["id"] == i
                    and not l.get("is_virtual")
                    and l.get("type") == "normal"
                ),
                None,
            )
            check(existing and existing["name"] == b["before"], "歌单已变化，请刷新")
            if op == "deleteList":
                result = api(f"playlists/{i}?delete_songs=false", method="DELETE")
                with insights.db() as c:
                    c.execute("delete from folders where id=?", (i,))
                return self.send(result)
            return self.send(api(f"playlists/{i}", dict(name=safe(b["name"])), "PUT"))
        if op == "deleteTrack":
            song = api("songs/" + str(i))
            check(
                song["title"] == b["before"]
                and song["id"] == i
                and song["type"] == "local",
                "曲目已变化，请刷新",
            )
            file_for(song)
            api(f"songs/{i}?delete_files=true", method="DELETE")
            insights.sync(api)
            return self.send(dict(ok=True))
        if op == "members":
            check(0 < i < 9007199254740991)
            return self.send(api(f"playlists/{i}/song-ids"))
        if op == "create":
            result = api("playlists", dict(name=safe(b["name"]), type="normal"))
            if b.get("folder") is True:
                with insights.db() as c:
                    c.execute(
                        "insert or ignore into folders values(?)", (result["id"],)
                    )
            return self.send(result)
        if op == "add":
            return self.send(api(f"playlists/{i}/songs", dict(song_ids=b["ids"])))
        if op == "move":
            return self.send(
                api(
                    f"playlists/{i}/songs/move",
                    dict(song_id=int(b["song"]), after_song_id=b.get("after")),
                    "PUT",
                )
            )
        if op == "sort":
            check(b["how"] in ["number_prefix", "name_asc", "name_desc"])
            return self.send(api(f"playlists/{i}/songs/sort", dict(action=b["how"])))
        if op == "remove":
            return self.send(
                api(f"playlists/{i}/songs/" + str(int(b["song"])), method="DELETE")
            )
        if op == "edit":
            return self.send(
                api(
                    "songs/" + str(i),
                    dict(title=b["title"], artist=b["artist"], album=b["album"]),
                    "PUT",
                )
            )
        if op == "voice":
            check(type(b["on"]) == bool)
            return self.send(
                mi(
                    "config",
                    dict(
                        conversation_monitor_enabled=b["on"],
                        voice_command_enabled=b["on"],
                    ),
                )
            )
        if op == "commands":
            with lock:
                check(
                    mi("custom-commands")["commands"] == b["before"],
                    "口令已变化，请刷新后重试",
                )
                return self.send(mi("custom-commands", dict(commands=b["commands"])))
        if op == "schedules":
            return self.send(mi("schedules"))
        if op == "master":
            return self.send(mi("config", dict(scheduled_tasks_enabled=bool(b["on"]))))
        if op == "deletetask":
            return self.send(
                mi("schedules?" + url.urlencode({"id": b["task"]}), method="DELETE")
            )
        if op == "schedule":
            return self.send(
                mi("schedules/toggle", dict(id=b["id"], enabled=b["enabled"]))
            )
        t = b.get("target", {})
        check(t in target(), "请先选择受管音箱")
        dest = {k: t[k] for k in ["account_id", "device_id"]}
        if op in ("queue", "mode"):
            params = dict(op=op, mode=b.get("mode"))
            if op == "queue":
                params.update(ids=b["ids"], start=b["start"], label=b["label"])
            x = mi("family", dict(**dest, **params))
            check(
                isinstance(x, dict)
                and (x.get("mode") if op == "mode" else x.get("ok")),
                "未确认播放操作",
            )
            return self.send(x)
        if op == "family":
            action = b.get("op", "read")
            check(
                action
                in (
                    "read",
                    "simulate",
                    "save",
                    "clear",
                    "exit",
                    "halt",
                    "nowQueue",
                    "pauseNative",
                    "resumeNative",
                    "speaker",
                )
            )
            result = mi(
                "family",
                dict(**dest, op=action, policy=b.get("policy"), text=b.get("text", "")),
            )
            return self.send(result)
        if op == "newtask":
            check(re.fullmatch(r"(?:[01]\d|2[0-3]):[0-5]\d", b["time"]))
            check(all(type(v) == int and 0 <= v <= 6 for v in b["days"]))
            params = dict(playlist_id=i, volume=b["volume"])
            if b.get("duration"):
                params["stop_after_minutes"] = b["duration"]
            return self.send(
                mi(
                    "schedules",
                    dict(
                        name=b["name"],
                        enabled=False,
                        action="play_playlist" if i else "stop",
                        schedule=dict(
                            type="weekly", time=b["time"], weekdays=b["days"]
                        ),
                        target=dict(devices=[dest]),
                        params=params if i else {},
                    ),
                )
            )
        query = "?" + url.urlencode(dest)
        timer = "voice-commands/sleep-timer"
        if op == "status":
            if insights.enabled():
                try:
                    pull(mi,dest)
                except Exception:
                    pass
            try:
                local = mi("player/status" + query)
            except Exception:
                local = {}
            try:
                device = mi("family", dict(**dest, op="speaker"))
            except Exception:
                device = {"state": "unknown"}
            try:
                sleep = mi(timer + query)
            except Exception:
                sleep = {}
            return self.send(dict(player=combine_status(local, device), timer=sleep))
        if op == "ask":
            text = b["text"].strip()[:1200]
            return self.send(
                mi("family", dict(**dest, op="ask", role=b["role"], text=text))
            )
        if op == "history":
            data = mi("chat/history" + query + "&limit=100")
            if b.get("all"):
                for j in range(100, min(1000, data["total"]), 100):
                    data["history"].extend(
                        mi("chat/history" + query + "&limit=100&offset=" + str(j))[
                            "history"
                        ]
                    )
            return self.send(data)
        if op == "control":
            action = b["action"]
            check(
                action
                in [
                    "player/" + v
                    for v in [
                        "toggle",
                        "stop",
                        "play",
                        "previous",
                        "next",
                        "mode",
                        "seek",
                        "speed",
                        "favorite/toggle",
                    ]
                ]
                + ["mina/volume", "mina/tts", timer, timer + "/cancel"]
            )
            return self.send(mi(action, {**b.get("params", {}), **dest}))
        raise ValueError("未知操作")


if __name__ == "__main__":
    insights.STATE.mkdir(parents=True,exist_ok=True)
    insights.init()
    ThreadingHTTPServer((os.getenv("HOME_BIND","127.0.0.1"), 58193), Handler).serve_forever()
