# 安装、诊断与回退

## 1. 确认前提

- 备份 Songloft 数据库、音乐目录、原插件包与插件配置。选择一个测试音箱。家庭版与官方版共享 miot 入口，不能同时安装。
- 安装 [家庭版](https://github.com/zhaodongxx/songloft-plugin-miot/tree/home/realtime) 的 miot.jsplugin.zip。在 Songloft 插件管理页上传，完成小米账号登录并指定受管设备。插件清单声明最低宿主 2.13.17，实际还需支持插件 SDK 2.32.0。首次测试不要启用 AI。
- 从源码编译插件可在 Node 22.18+ 环境按下面命令执行，若使用配套离线包可直接取出插件。

~~~sh
git clone -b home/realtime https://github.com/zhaodongxx/songloft-plugin-miot.git
cd songloft-plugin-miot
git checkout cfefbaabfb2fa82c07788e48f78051b055683a33
npm ci
npm ci --prefix frontend
npm run build
npm run validate
# 产物 dist/miot.jsplugin.zip
~~~

## 2. 配置 Home

回到 Home 根目录，复制 .env.example 为 .env。将服务地址设为可信的 Songloft 地址，跨主机时使用 HTTPS，默认 http://127.0.0.1:58091，不带 API 后缀。SONGLOFT_USER 是唯一登录用户，需具备插件和曲库管理权限。密码仅在网页输入。HOME_TZ 使用 IANA 时区名。设备定时计划仍按宿主时区。

MUSIC_ROOT 必须与 Songloft 返回的音乐绝对路径一致，不可指定整个磁盘。HOME_UID 和 HOME_GID 使用有曲库读写权限的非 root 数字用户和组。预先创建 HOME_STATE 并限制为该用户可读写，确保 Songloft 能读到新增音频。以下为默认路径示例，请替换 UID/GID。

~~~sh
sudo install -d -m 700 -o 1000 -g 1000 /var/lib/songloft-home
docker compose config --quiet
docker compose up -d --build
docker compose ps
curl -fsS http://127.0.0.1:58193/home/ | head
~~~

Home 监听本机 58193，插件无需访问这个端口。Songloft 可运行在独立容器中，确保 Home 能访问 API，并以同一绝对路径挂载曲库。不要公开 58193。

## 3. 对外入口

将 deploy/home.conf 的内容放入已有 HTTPS server 块，检查 nginx -t 后重载。只转发 /home/，禁止代理 /internal/。Secure Cookie 需要 HTTPS。首次登录后在设置中启用家庭模式并检查内容库，再用设置中的语音预览测试别名。将同一条口令说给音箱，核对是否双播、停后是否自行续播。

- 没有受管设备时，先在插件后台添加音箱。启用家庭模式会影响同一插件实例下的所有设备。
- 同步失败时核对家庭版 110、API 地址、设备和权限，修复后点重新同步。旧版 109 不兼容。首次测试可暂时停止 Home，验证插件仍能按已保存的别名点播，再启动 Home 检查记录。
- 上传失败时检查两个进程的文件访问权限、FFmpeg、磁盘余量与代理请求体限制。永久删除会删除文件。
- 启用 AI 前，先在插件后台配置模型，再到 Home 的 AI 伙伴选择角色，检查预算设置和价格。

## 4. 退出测试

执行 docker compose down，撤销单独添加的 Nginx 片段并检查重载。通过 Songloft 恢复原版插件与原配置。保留音乐和 Home 状态目录。无需回滚整个曲库数据库，恢复旧快照前先备份新数据。
