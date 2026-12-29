"""Interactive launcher for a new installation. Never replace existing credentials."""
import getpass
import os
from pathlib import Path
import subprocess
import sys

if __name__ == "__main__":
    os.chdir(Path(__file__).resolve().parents[1])
    if not Path("miot.jsplugin.zip").is_file():
        sys.exit("请解压完整发布包，源码用户先按 docs/install.md 编译插件。")
    if not Path(".env").exists():
        pwd = getpass.getpass("设置管理员密码（至少 12 位，不含单引号和反斜杠）: ")
        if len(pwd)<12 or any(x in pwd for x in ("'", "\\", "\r", "\n")) or pwd != getpass.getpass("确认密码: "):
            sys.exit("两次输入不一致或格式不正确，尚未创建配置。")
        with os.fdopen(os.open(".env", os.O_CREAT|os.O_EXCL|os.O_WRONLY, 0o600), "w", encoding="utf8") as f:
            f.write("ADMIN_PASSWORD='"+pwd+"'\nSONGLOFT_USER=admin\nHOME_TZ=Asia/Shanghai\n")
    elif not any(line.startswith("ADMIN_PASSWORD=") for line in Path(".env").read_text().splitlines()):
        sys.exit("检测到已有配置。接入已有服务请使用 compose.existing.yaml。")
    subprocess.run(["docker","compose","up","-d","--build"], check=True)
    print("请在服务器本机打开 http://localhost:58091 绑定音箱，再到 http://localhost:58193/home/ 完成设置。手机访问请配置 HTTPS 代理。")
