import hashlib
import json
import os
import shutil
import subprocess
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from insights import need, sync, db

VIDEO = {
    ".mp4",
    ".mov",
    ".mkv",
    ".webm",
    ".avi",
    ".m4v",
    ".flv",
    ".3gp",
    ".ts",
    ".mpg",
    ".mpeg",
}
jobs = {}
worker = ThreadPoolExecutor(max_workers=1)
guard = threading.Lock()


def fingerprint(p):
    with p.open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


def extract(tmp):
    opts = [
        "-v",
        "error",
        "-protocol_whitelist",
        "file",
        "-format_whitelist",
        "mov,matroska,webm,avi,flv,mpegts,mpeg,ogg,asf,aac,mp3,wav,flac",
    ]
    probe = subprocess.run(
        [
            "ffprobe",
            *opts,
            "-select_streams",
            "a:0",
            "-show_entries",
            "stream=codec_name",
            "-of",
            "json",
            str(tmp),
        ],
        capture_output=True,
        timeout=40,
        check=True,
    )
    streams = json.loads(probe.stdout)["streams"]
    need(streams, "视频没有音轨")
    codec = streams[0]["codec_name"]
    ext = {
        "aac": ".m4a",
        "alac": ".m4a",
        "mp3": ".mp3",
        "flac": ".flac",
        "opus": ".opus",
        "vorbis": ".ogg",
    }.get(codec)
    out = tmp.with_suffix(ext or ".flac")
    try:
        subprocess.run(
            [
                "ffmpeg",
                "-nostdin",
                "-y",
                *opts,
                "-threads",
                "1",
                "-i",
                str(tmp),
                "-map",
                "0:a:0",
                "-vn",
                "-map_metadata",
                "-1",
                "-threads",
                "1",
                "-c:a",
                "copy" if ext else "flac",
                "-fs",
                str(min(4 * 2**30, shutil.disk_usage(tmp).free - 2**30)),
                str(out),
            ],
            timeout=900,
            check=True,
        )
        need(
            out.stat().st_size > 0
            and shutil.disk_usage(tmp).free > 2**30
            and out.stat().st_size < 4 * 2**30 - 1048576,
            "剩余空间不足",
        )
        return out, "原音轨" if ext else "无损转存"
    except Exception:
        out.unlink(missing_ok=True)
        raise


def submit(tmp, dest, name, uid, api):
    with guard:
        if uid in jobs and jobs[uid]["busy"]:
            return
        job = jobs[uid] = dict(key=uid, name=name, status="排队中", busy=True)
        for k in list(jobs)[:-60]:
            if not jobs[k]["busy"]:
                del jobs[k]

    def run():
        src = tmp
        try:
            job["status"] = "检查音频"
            note = "原文件"
            if Path(name).suffix.lower() in VIDEO:
                job["status"] = "提取音轨"
                need(
                    shutil.disk_usage(tmp).free > 2**30 + tmp.stat().st_size,
                    "提取空间不足",
                )
                src, note = extract(tmp)
            end = dest / (Path(name).stem + src.suffix if src != tmp else name)
            digest = fingerprint(src)
            for p in dest.iterdir():
                if (
                    p.is_file()
                    and not p.is_symlink()
                    and p.stat().st_size == src.stat().st_size
                    and fingerprint(p) == digest
                ):
                    job["status"] = "已跳过重复内容"
                    return
            if end.exists():
                end = end.with_name(end.stem + "-" + digest[:10] + end.suffix)
            os.chmod(src, 0o660)
            os.utime(src, (time.time() - 15,) * 2)
            os.link(src, end)
            job["status"] = "加入曲库"
            for _ in range(60):
                if api("scan/progress").get("status") not in (
                    "scanning",
                    "running",
                    "pending",
                ):
                    break
                time.sleep(1)
            api("scan", {"paths": [str(dest)]})
            for _ in range(90):
                time.sleep(1)
                state = api("scan/progress").get("status")
                if state == "completed":
                    paths = {}
                    sync(api, paths)
                    if str(end) in paths:
                        with db() as c:
                            c.execute(
                                "insert or replace into uploads values(?,?)",
                                (paths[str(end)], time.time()),
                            )
                        job.update(track=paths[str(end)], status="已入库 · " + note)
                        break
                    if _ >= 5:
                        job["status"] = "未找到入库记录，请重新扫描"
                        break
                if state == "failed":
                    break
            if job["status"] == "加入曲库":
                job["status"] = "文件已保存，请重新扫描"
        except Exception as ex:
            job["status"] = (
                "文件已保存，请重新扫描"
                if job["status"] == "加入曲库"
                else str(ex)
                if isinstance(ex, ValueError)
                else "处理失败，请检查文件格式或重试"
            )
        finally:
            src.unlink(missing_ok=True)
            tmp.unlink(missing_ok=True)
            job["busy"] = False

    worker.submit(run)
