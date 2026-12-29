import sys, tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))
import insights as m
from insights import handle

with tempfile.TemporaryDirectory() as tmp:
    m.STATE = Path(tmp)
    m.init()
    s = m.profile()
    assert [r["name"] for r in s["roles"]] == ["小智", "孔老师", "月亮老师"]
    cfg = handle("config", {})["prefs"]
    cfg.update(budget=0.001, stop=True, offpeak=False)
    handle("prefs", cfg)
    cfg["roles"][0]["words"] = "孔老师"
    try:
        handle("prefs", cfg)
    except ValueError:
        pass
    else:
        raise AssertionError()
    m.sync(
        lambda _: dict(
            songs=[
                dict(id=i, title=t, artist="甲", file_path="/绘本/" + t)
                for i, t in enumerate(["春天", "毛毛虫", "秋天", "秋天"], 1)
            ]
        )
    )
    handle("label", dict(ids=[2], aliases="小虫"))
    tracks = {x["id"]:x for x in m.profile()["tracks"]}
    assert tracks[2]["aliases"]=="小虫" and "绘本" in tracks[2]["tags"]
    assert "file_path" not in tracks[2]
    u = dict(
        id="c1",
        role="小智",
        session="s",
        model="test",
        ms=1200,
        ok=True,
        usage=dict(
            prompt_tokens=1000, completion_tokens=100, prompt_cache_hit_tokens=100
        ),
    )
    m.ingest([dict(key="test",at=m.time.time()*1000,op="usage",data=u)])
    m.ingest([dict(key="test",at=m.time.time()*1000,op="usage",data=u)])
    assert m.profile()["blocked"]
    m.ingest([dict(key="test2",at=m.time.time()*1000,op="route",data=dict(route="native",miss="小熊"))])
    handle("wanted", dict(word="小熊", add=True))
    with m.db() as c:
        for t, p in [(0, 1), (5, 6), (10, 50), (15, 55), (45, 60)]:
            m.sample(c, dict(id=1, pos=p, duration=80, device="d"), m.time.time() + t)
    s = handle("stats", dict(start=m.day(), end=m.day()))
    assert (
        s["wanted"] == ["小熊"]
        and s["calls"][0]["n"] == 1
        and abs(s["spent"] - 0.002604) < 1e-8
    )
    assert (
        sum(r["secs"] for r in s["plays"]) == 10
        and sum(r["n"] for r in s["plays"]) == 2
    )
    assert s["routes"][0]["word"] == "小熊"
    print("Home tests passed")


# The first scanned song may be unrelated to the upload.
import media

with tempfile.TemporaryDirectory() as tmp:
    root = Path(tmp)
    m.STATE = root
    m.init()
    dest = root / "audio"
    dest.mkdir()
    part = root / "file.part"
    part.write_bytes(b"test-only")

    def host(path, *args):
        if path == "scan":
            return {}
        if path == "scan/progress":
            return {"status": "completed"}
        return {
            "songs": [
                {"id": 89, "file_path": "/other.mp3"},
                {"id": 42, "file_path": str(dest / "random.mp3")},
            ]
        }

    media.submit(part, dest, "random.mp3", "a", host)
    media.worker.submit(lambda: None).result(timeout=10)
    assert media.jobs["a"]["track"] == 42 and not media.jobs["a"]["busy"]
    print("Upload ID test passed")

from app import combine_status

check = combine_status(
    {"state": "stopped", "is_playing": False},
    {"state": "playing", "title": "原生曲目", "position": 12},
)
assert (
    check["native"]
    and check["is_playing"]
    and check["current_song"]["title"] == "原生曲目"
)
assert combine_status({}, {"state": "playing"})["current_song"]["title"]
assert combine_status({}, {"state": "unknown"})["unconfirmed"]
assert not combine_status(
    {"current_song": {"id": 2}, "state": "playing"}, {"state": "stopped"}
).get("current_song")
with tempfile.TemporaryDirectory() as tmp:
    m.STATE = Path(tmp)
    m.init()
    m.sync(
        lambda _: dict(
            songs=[
                dict(id=i, title=str(i), file_path="/test" + str(i))
                for i in range(1, 5)
            ]
        )
    )
    handle("retag", dict(add="绘本，中文", ids=[1, 2, 3]))
    handle("retag", dict(remove=["中文"], ids=[1, 2]))
    handle("retag", dict(remove=["绘本"], rename="故事"))
    with m.db() as c:
        assert [s["tags"] for s in m.catalog(c)] == ["", "中文，故事", "故事", "故事"]
    handle("retag", dict(remove=["中文", "故事"]))
    with m.db() as c:
        assert len(m.catalog(c)) == 4 and not any(x["tags"] for x in m.catalog(c))
    print("Native status and group edits passed")

with tempfile.TemporaryDirectory() as tmp:
    m.STATE = Path(tmp)
    m.init()
    handle("newtag", {"name": "绘本"})
    assert handle("config", {})["tagNames"] == ["绘本"]
    handle("retag", {"remove": ["绘本"], "rename": "图画书"})
    assert handle("config", {})["tagNames"] == ["图画书"]
    handle("retag", {"remove": ["图画书"]})
    assert not handle("config", {})["tagNames"]
    print("Empty tag lifecycle passed")
