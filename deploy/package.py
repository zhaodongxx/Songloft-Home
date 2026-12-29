"""Build the downloadable runtime kit from tracked files and the tested plugin."""
import hashlib
import json
from pathlib import Path
import shutil
import subprocess
import zipfile

root = Path(__file__).resolve().parents[1]
out = root / "artifacts" / "release"
out.mkdir(parents=True, exist_ok=True)
plugin = root / "plugins/miot/dist/miot.jsplugin.zip"
with zipfile.ZipFile(plugin) as z:
    meta = json.loads(z.read("plugin.json"))
    if meta["version"] != json.loads((root/"plugins/miot/plugin.json").read_text(encoding="utf8"))["version"]:
        raise RuntimeError("Plugin version mismatch")
files = subprocess.check_output(["git","ls-files","-z","backend","frontend","docs","deploy","LICENSE","README.md","README.en.md","VERSION","CHANGELOG.md","SECURITY.md","CONTRIBUTING.md",".dockerignore",".env.example","compose.yaml","compose.existing.yaml","Dockerfile"], cwd=root).decode().strip(chr(0)).split(chr(0))
kit = out / "songloft-home.zip"
with zipfile.ZipFile(kit,"w",zipfile.ZIP_DEFLATED) as z:
    for name in files:
        z.write(root/name,name)
    z.write(plugin,"miot.jsplugin.zip")
    for rel in subprocess.check_output(["git","ls-files","plugins/miot"],cwd=root).decode().splitlines():
        if "LICENSE" not in rel: continue
        f=root/rel
        if f.is_file() and not {"node_modules","dist"}.intersection(f.parts):
            z.write(f,f.relative_to(root))
    z.write(root/"plugins/miot/README.md","plugins/miot/README.md")
with zipfile.ZipFile(kit) as z:
    assert not z.testzip()
shutil.copyfile(plugin,out/"miot.jsplugin.zip")
shutil.copyfile(root/"compose.yaml",out/"compose.yaml")
(out/"SHA256SUMS").write_text("".join(hashlib.sha256(p.read_bytes()).hexdigest()+"  "+p.name+chr(10) for p in (kit,out/"miot.jsplugin.zip",out/"compose.yaml")),encoding="ascii")
