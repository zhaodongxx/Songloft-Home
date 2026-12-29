# 安装、升级与回退

需要 Linux、Docker Compose v2 和 Python 3.9 以上。请在独立目录解压发布包，避免覆盖已有配置。全新安装会拉取 Songloft 和 Python 镜像，并下载 FFmpeg 等系统依赖，首次启动需要网络。请使用可信的私人网络。

## 全新安装

1. 下载并解压本项目的 songloft-home.zip。在解压目录运行 `python3 deploy/install.py`，输入两次新密码。密码保存在本机权限为 600 的 .env，请勿上传。已有 .env 不会被覆盖。
2. 执行 `docker compose ps -a`。setup 成功退出是正常现象。脚本检查捆绑插件、等待曲库启动、登录、上传、复查版本并访问插件接口。遇到已有不同版本时会停止，请先备份再手动升级。
3. 在服务器本机打开 http://localhost:58091 ，以 admin 登录。远程部署见下文。进入设置，填好音箱能访问的服务器地址。在插件管理中打开「家庭音箱」，登录小米账号，设定受管设备。
4. 在 http://localhost:58193/home/ 使用同一密码登录。选择音箱。启用家庭模式会把配置同步到全部受管音箱。按需开启对话监听，插件将能读取小爱对话。只需手机播放时可以跳过。设置里可重新打开初次设置。
5. 上传一段自有录音，先点播放，再测试语音别名、停止、未匹配回退和家居控制。使用 AI 前需单独在插件配置模型和密钥，家庭模式下可在 Home 选择角色。

### 远程访问与音箱取流

默认只绑定服务器回环地址。远程管理可通过 SSH 转发后在电脑上打开上面的两个 localhost 地址。

```sh
ssh -L 58091:127.0.0.1:58091 -L 58193:127.0.0.1:58193 user@server
```

- **手机**　将 deploy/home.conf 放入已有 Nginx HTTPS 站点的 server 块内，检查配置并重载，访问 `https://你的域名/home/`。登录依赖 Secure Cookie，请勿直接用手机访问 HTTP 的局域网地址。
- **音箱**　音箱需要能访问 Songloft 本身。推荐在受信局域网另设一个只允许家庭设备访问的反向代理，转发到服务器的 127.0.0.1:58091。将该代理地址填到 Songloft 的服务器地址设置。不要填 localhost、Docker 服务名或 /home/。确保音箱能解析域名并信任证书。
- **仅限可信局域网的替代做法**　在 .env 设置 SONGLOFT_BIND 为服务器实际的私网 IPv4 地址，例如 `SONGLOFT_BIND=192.168.1.20`，执行 `docker compose up -d`。这会将曲库端口从回环改绑到该地址。此时在 Songloft 设置里填 `http://192.168.1.20:58091`，本机访问和转发也要换成同一 IP。此方式会向局域网开放整个曲库服务，HTTP 没有加密，请限制访问范围。不要使用公网地址或 0.0.0.0。

## 接入已有 Songloft

不要运行全新安装命令。先备份曲库数据库、插件包、插件设置和 Home 的状态目录。当前配套宿主为 Songloft 2.13.17。将安装包中的 miot.jsplugin.zip 上传到原有插件管理页，替换并启用。两者共享 miot 入口，不能并行启用。请保留原有数据，核对账号、受管音箱和定时任务。

```sh
# 仅在没有 .env 时创建
test -f .env || cp .env.example .env
# 编辑 .env 后再执行，按你的实际 UID、GID 和路径替换下一行
sudo install -d -m 700 -o 1000 -g 1000 /var/lib/songloft-home
docker compose -f compose.existing.yaml config --quiet
docker compose -f compose.existing.yaml up -d --build
```

SONGLOFT_URL 填可信的服务地址，不带 /api/v1。跨主机请使用 HTTPS。SONGLOFT_USER 需要插件和曲库管理权限，密码只在登录时输入。MUSIC_ROOT 必须与 Songloft 返回的音乐绝对路径一致，不能是磁盘根目录。HOME_UID 和 HOME_GID 为有曲库读写权限的非 root 用户和组。HOME_STATE 保存家庭设置，请勿放入曲库。使用原部署的 HTTPS 配置或按上文代理 /home/。

## 从源码构建

仅在使用 Git 源码时需要 Node 22.18+ 和 Python 3.12。根目录执行以下命令，再解压 artifacts/release/songloft-home.zip 进行安装。

```sh
cd plugins/miot
npm ci
npm ci --prefix frontend
npm run build --ignore-scripts
npm run validate
cd ../..
python3 deploy/package.py
```

## 排查与回退

- 全新安装执行 `docker compose logs --tail=80 setup home`。若插件自动安装失败，可在插件管理中手工安装包内版本，再运行启动命令。现有服务只查看 compose.existing.yaml 对应的 home 日志。
- 不能点播时依次检查服务器地址、插件状态、受管音箱、对话监听和家庭模式同步。先验证手机播放再测试语音。小米云可能先行响应。
- 升级时保留 .env、安装目录名和数据卷。先备份，手工替换插件，再按原安装方式重建服务。旧版回调协议不再使用。
- 回退前在 Home 关闭家庭模式，按需关闭语音监听。执行原 Compose 文件对应的 down，保留卷。恢复原插件、匹配的状态备份和原服务配置。全新部署的数据卷为 library、home-data、songloft-data，不要使用 down -v。
