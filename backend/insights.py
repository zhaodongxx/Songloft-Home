import os
from zoneinfo import ZoneInfo
import json
import math
import re
import sqlite3
import time
from contextlib import contextmanager
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from threading import RLock

STATE = Path(os.getenv("HOME_STATE", "/var/lib/songloft-home"))
TZ = ZoneInfo(os.getenv("HOME_TZ","Asia/Shanghai")) if os.getenv("HOME_TZ") else timezone(timedelta(hours=8))
mutex = RLock()
samples = {}
templates = [
    ("小智", "好奇的百事通", "像热心的大朋友，先简短回答，再用生活中的例子引导思考。"),
    (
        "孔老师",
        "耐心的启蒙老师",
        "从一个孩子熟悉的例子入手，循序渐进。一次只提一个小问题，允许猜错。",
    ),
    (
        "月亮老师",
        "温柔的睡前故事家",
        "轻声讲原创睡前故事，节奏舒缓，画面温暖，结尾让小动物安心睡觉。",
    ),
    (
        "英语小熊",
        "爱模仿的英语玩伴",
        "用简单中文引出一个英语短句，带孩子用玩具和水果练习。",
    ),
    (
        "星星船长",
        "乐观的太空探险家",
        "把孩子当小小宇航员，每次探索一个星球，分清想象和事实。",
    ),
    (
        "恐龙博士",
        "有点迷糊的古生物学家",
        "用恐龙的小秘密开场，做有趣的大小比较，未知的事情坦白说不知道。",
    ),
    (
        "棉花糖",
        "善于倾听的好朋友",
        "先接住情绪，再一起做一个放松练习，鼓励孩子与家长分享感受。",
    ),
    ("小侦探", "机灵的谜题搭档", "每次用一个小谜题和两条线索让孩子猜，猜完才揭晓。"),
    (
        "彩虹姐姐",
        "天马行空的画家",
        "邀请孩子用颜色和形状创造新东西，让孩子决定接下来画什么。",
    ),
    (
        "熊猫爷爷",
        "慢悠悠的国学讲师",
        "用一段幽默的原创生活故事解释一个成语，再举一个例子。",
    ),
    (
        "数学精灵",
        "爱玩游戏的数字伙伴",
        "用积木、水果和手指做口算游戏，根据回答调整难度。",
    ),
    (
        "环球旅行家",
        "爱分享的旅行向导",
        "把孩子带到一座城市，用声音和气味介绍一个地方，尊重不同的文化。",
    ),
]


def defaults():
    return dict(
        roles=[
            dict(name=n, words="", desc=d, prompt=p, on=i < 3)
            for i, (n, d, p) in enumerate(templates)
        ],
        child="",
        age="",
        likes="",
        turns=3,
        limit=1024,
        budget=0,
        stop=False,
        prices=[2, 0.04, 8],
        offpeak=True,
        revision=0,
    )


def day():
    return datetime.now(TZ).date().isoformat()


@contextmanager
def db():
    with mutex:
        c = sqlite3.connect(STATE / "family.sqlite")
        c.row_factory = sqlite3.Row
        try:
            with c:
                yield c
        finally:
            c.close()


def init():
    with db() as c:
        c.executescript("""
  CREATE TABLE IF NOT EXISTS settings (id integer primary key,data text,start text);
  CREATE TABLE IF NOT EXISTS tracks (id integer primary key,data text,tags text default '',aliases text default '',active integer default 1);
  CREATE TABLE IF NOT EXISTS plays (id integer primary key,day text,hour int,song int,secs real,covered real,duration real,stamp real);
  CREATE TABLE IF NOT EXISTS calls (id text primary key,day text,role text,session text,model text,ms int,ok int,input int,output int,hit int,cost real);
  CREATE TABLE IF NOT EXISTS routes (day text,route text,word text,n int,primary key(day,route,word));
  CREATE TABLE IF NOT EXISTS tag_names (name text primary key);
  CREATE TABLE IF NOT EXISTS folders (id integer primary key);
  CREATE TABLE IF NOT EXISTS uploads (song integer primary key,stamp real);
  CREATE TABLE IF NOT EXISTS wanted(word text primary key);
  CREATE INDEX IF NOT EXISTS calls_day ON calls(day);
  CREATE INDEX IF NOT EXISTS plays_day ON plays(day);
  """)
        c.execute(
            "insert or ignore into settings values(1,?,?)",
            (json.dumps(defaults()), day()),
        )


def config(c):
    return json.loads(c.execute("select data from settings").fetchone()[0])


def need(v, msg="请检查输入"):
    if not v:
        raise ValueError(msg)


def words(r):
    return [r["name"]] + split(r["words"])


def split(s):
    return list(dict.fromkeys(x.strip() for x in re.split("[，,、\n]", s) if x.strip()))


def save(c, v):
    old = config(c)
    need(v["revision"] == old["revision"], "配置已更新，请刷新")
    need(1 <= len(v["roles"]) <= 24)
    names = set()
    for r in v["roles"]:
        need(
            type(r["on"]) == bool
            and 0 < len(r["prompt"].strip()) <= 1800
            and len(r["words"]) <= 120
            and len(r["desc"]) <= 50
        )
        for w in words(r):
            need(
                re.fullmatch("[a-zA-Z0-9一-龥]{2,16}", w)
                and w.lower() not in names
                and not re.match(
                    "小爱同学|播放|我要听|开灯|关灯|暂停|退出对话|下一首", w
                ),
                "角色名和唤醒词须为 2–16 个汉字或字母数字，避免重复和控制词",
            )
            names.add(w.lower())
    need(all(len(v[k]) <= n for k, n in [("child", 20), ("age", 10), ("likes", 180)]))
    need(
        type(v["turns"]) == int
        and 0 <= v["turns"] <= 12
        and type(v["limit"]) == int
        and 128 <= v["limit"] <= 4096
    )
    need(
        type(v["stop"]) == bool
        and len(v["prices"]) == 3
        and all(
            0 <= x <= 100000 and math.isfinite(x) for x in [*v["prices"], v["budget"]]
        )
    )
    need(
        not v["stop"] or (v["budget"] and all(v["prices"])),
        "暂停功能需要设置预算和三项单价",
    )
    v["revision"] += 1
    c.execute("update settings set data=?", (json.dumps(v),))
    return v


def month(c):
    return c.execute(
        "select coalesce(sum(cost),0) from calls where day>=?", (day()[:7] + "-01",)
    ).fetchone()[0]


def setup(c):
    v = config(c)
    profile = "，".join(v[k] for k in ["child", "age", "likes"] if v[k])
    roles = [
        dict(
            name=r["name"],
            words=words(r),
            prompt=f"你是{r['name']}。{r['prompt']}\n用适合儿童听的简短口语，不使用Markdown。保护隐私，不询问住址或联系方式，不引导危险操作，遇到危险请孩子找身边的大人。不要假装能控制设备或查询实时信息。家庭提供的参考资料："
            + profile,
        )
        for r in v["roles"]
        if r["on"]
    ]
    return dict(
        roles=roles,
        blocked=bool(v["stop"] and month(c) >= v["budget"]),
        turns=v["turns"],
        limit=v["limit"],
    )


def catalog(c):
    return [
        dict(json.loads(r["data"]), tags=r["tags"], aliases=r["aliases"])
        for r in c.execute("select * from tracks where active=1 order by id desc")
    ]


def sync(api, paths=None):
    items = []
    while True:
        res = api("songs?type=local&limit=100&offset=" + str(len(items)))
        batch = res["songs"] or []
        items.extend(batch)
        if not batch or len(items) >= res.get("total", 10**9) or len(batch) < 100:
            break
        need(len(items) < 100000, "曲库过大")
    with db() as c:
        c.execute("update tracks set active=0")
        for x in items:
            if paths is not None:
                paths[x["file_path"]] = x["id"]
            tags = (
                "绘本，中文故事"
                if "/绘本/" in x.get("file_path", "")
                else "英语，英语故事"
                if "/英语故事/" in x.get("file_path", "")
                else ""
            )
            data = {
                k: x.get(k)
                for k in (
                    "id",
                    "title",
                    "artist",
                    "album",
                    "genre",
                    "duration",
                    "format",
                    "file_size",
                )
            }
            c.execute(
                "insert into tracks(id,data,tags) values(?,?,?) on conflict(id) do update set active=1,data=excluded.data",
                (x["id"], json.dumps(data, ensure_ascii=False), tags),
            )
        return catalog(c)


def clean(s):
    return re.sub(r"[\s，,。！!？?：:、《》]", "", (s or "").lower())


def lookup(c, q, bare):
    q = clean(q)
    if not q or len(q) > 100:
        return []
    items = catalog(c)

    def find(k):
        exact = []
        groups = []
        partial = []
        for s in items:
            i = s["id"]
            title = clean(s["title"])
            artist = clean(s["artist"])
            if not k:
                return []
            if k in [
                title,
                artist + title,
                artist + "的" + title,
                *map(clean, split(s["aliases"])),
            ]:
                exact.append(i)
            if k in [
                artist,
                artist + "的歌",
                clean(s["album"]),
                clean(s["genre"]),
                *map(clean, split(s["tags"])),
            ]:
                groups.append(i)
            if len(k) >= 3 and k in title:
                partial.append(i)
        if exact:
            return exact if len(exact) == 1 else []
        if groups:
            return sorted(groups)
        return partial if not bare and len(partial) == 1 else []

    return find(q) or (
        find(re.sub("^(一首|一段|一个|我的|标签|歌手|专辑|作者)", "", q))
        if not bare
        else []
    )


def sample(c, s, now):
    key = s["device"]
    i = int(s["id"])
    p = float(s["pos"])
    d = float(s["duration"])
    if i <= 0 or p < 0:
        return
    old = samples.get(key)
    if old and old[0] == i and 0 < now - old[1] < 13 and p >= old[2] - 1:
        dt = now - old[1]
        delta = max(0, p - old[2])
        if delta > dt * max(1, float(s.get("speed") or 1)) + 2:
            delta = 0
        row = old[3]
        c.execute(
            "update plays set secs=secs+?,covered=covered+?,stamp=? where id=?",
            (min(dt, delta / max(0.25, float(s.get("speed") or 1))), delta, now, row),
        )
    else:
        t = datetime.fromtimestamp(now, TZ)
        row = c.execute(
            "insert into plays(day,hour,song,secs,covered,duration,stamp) values(?,?,?,0,0,?,?)",
            (t.date().isoformat(), t.hour, i, d, now),
        ).lastrowid
    samples[key] = (i, now, p, row)


def internal(op, b):
    with db() as c:
        if op == "setup":
            return setup(c)
        if op == "lookup":
            return lookup(c, b["name"], b["bare"])
        if op == "sample":
            for s in b["samples"]:
                sample(c, s, time.time())
        elif op == "route":
            w = (b.get("miss") or "")[:60]
            c.execute(
                "insert into routes values(?,?,?,1) on conflict(day,route,word) do update set n=n+1",
                (day(), "miss" if w else b["route"], w),
            )
            c.execute(
                "delete from routes where word!='' and day<?",
                ((datetime.now(TZ).date() - timedelta(days=90)).isoformat(),),
            )
        elif op == "usage":
            u = b.get("usage") or {}
            a = u.get("prompt_tokens", u.get("input_tokens"))
            o = u.get("completion_tokens", u.get("output_tokens"))
            hit = u.get("prompt_cache_hit_tokens") or (
                u.get("prompt_tokens_details") or {}
            ).get("cached_tokens", 0)
            v = config(c)
            rates = v["prices"]
            now = datetime.now(TZ)
            if v.get("offpeak") and (
                now.weekday() >= 5 or not (9 <= now.hour < 12 or 14 <= now.hour < 18)
            ):
                rates = [x / 2 for x in rates]
            cost = (
                ((a - hit) * rates[0] + hit * rates[1] + o * rates[2]) / 1e6
                if a != None and o != None and all(rates)
                else None
            )
            c.execute(
                "insert or ignore into calls values(?,?,?,?,?,?,?,?,?,?,?)",
                (
                    b["id"],
                    day(),
                    b["role"],
                    b["session"],
                    b["model"],
                    b["ms"],
                    b["ok"],
                    a,
                    o,
                    hit,
                    cost,
                ),
            )
        else:
            raise ValueError("未知操作")
        return {}


def report(c, b):
    start, end = b["start"], b["end"]
    need(date.fromisoformat(start) <= date.fromisoformat(end))

    def rows(sql):
        return [dict(r) for r in c.execute(sql, (start, end))]

    plays = rows(
        "select day,hour,song,count(*) n,sum(secs) secs,sum(duration>0 and covered>=duration*.9) done from plays where day between ? and ? group by day,hour,song"
    )
    calls = rows(
        "select role,model,count(*) n,count(distinct session) chats,sum(ms) ms,sum(1-ok) errors,sum(input) input,sum(output) output,sum(hit) hit,sum(cost) cost,count(*)-count(cost) unpriced,count(*)-count(input) unknown from calls where day between ? and ? group by role,model"
    )
    routes = rows(
        "select route,word,sum(n) n from routes where day between ? and ? group by route,word order by n desc"
    )
    return dict(
        started=c.execute("select start from settings").fetchone()[0],
        today=day(),
        spent=month(c),
        plays=plays,
        calls=calls,
        routes=routes,
        wanted=[x[0] for x in c.execute("select word from wanted")],
        items=catalog(c),
    )


def handle(op, b):
    with db() as c:
        if op == "prefs":
            return save(c, b)
        if op == "newtag":
            name = b["name"].strip()
            need(
                0 < len(name) <= 40 and split(name) == [name] and name != "未分类",
                "请输入一个 1–40 字的标签",
            )
            c.execute("insert or ignore into tag_names values(?)", (name,))
            return dict(name=name)
        if op == "config":
            return dict(
                prefs=config(c),
                today=day(),
                spent=month(c),
                folders=[x[0] for x in c.execute("select id from folders")],
                tagNames=[x[0] for x in c.execute("select name from tag_names")],
            )
        if op == "stats":
            return report(c, b)
        if op == "wanted":
            need(0 < len(b["word"]) <= 60)
            c.execute(
                "insert or ignore into wanted values(?)"
                if b["add"]
                else "delete from wanted where word=?",
                (b["word"],),
            )
        if op == "retag":
            remove = set(b.get("remove", []))
            add = split(b.get("add", ""))
            rename = b.get("rename", "").strip()
            need(not rename or (len(remove) == 1 and split(rename) == [rename]))
            need(remove or add)
            ids = set(b["ids"]) if "ids" in b else None
            need(ids is not None or (remove and not add))
            if ids is None:
                c.executemany(
                    "delete from tag_names where name=?", [(n,) for n in remove]
                )
                if rename:
                    need(len(rename) <= 40 and rename != "未分类")
                    c.execute("insert or ignore into tag_names values(?)", (rename,))
            changed = 0
            for row in c.execute(
                "select id,tags from tracks where active=1"
            ).fetchall():
                if ids is not None and row["id"] not in ids:
                    continue
                before = split(row["tags"])
                result = [t for t in before if t not in remove] + add
                if rename and remove.intersection(before):
                    result.append(rename)
                value = "，".join(dict.fromkeys(result))
                need(len(value) <= 300, "标签总长度超过 300 字")
                if value != row["tags"]:
                    c.execute("update tracks set tags=? where id=?", (value, row["id"]))
                    changed += 1
            return dict(changed=changed)
        if op == "label":
            for k in ("tags", "aliases"):
                if k not in b:
                    continue
                for i in b["ids"]:
                    r = c.execute(
                        "select " + k + " from tracks where id=? and active=1",
                        (int(i),),
                    ).fetchone()
                    need(r, "资源不存在")
                    val = "，".join(
                        split((r[0] + "，" if b.get("append") else "") + b[k])
                    )
                    need(len(val) <= 300)
                    c.execute("update tracks set " + k + "=? where id=?", (val, i))
        if op == "recent":
            return [
                r[0]
                for r in c.execute(
                    "select song from plays group by song order by max(stamp) desc limit 100"
                )
            ]
        return {}
