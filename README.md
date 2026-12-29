# Songloft Home · 家庭音箱

[English](README.en.md) · [家庭版插件](https://github.com/zhaodongxx/songloft-plugin-miot/tree/home/realtime) · [部署与回退](docs/install.md) · [隐私](SECURITY.md)

给孩子录一段故事，上传到手机网页，起个容易记的别名。下次说“小爱同学，播放毛毛虫”，音箱就能优先查找自家的录音。天气、闹钟和家居指令继续交给小爱。想问问题时，再喊你选好的 AI 角色名字。

<p><img src="docs/tags.png" alt="按标签选故事" width="38%"> <img src="docs/player.png" alt="播放详情与队列" width="38%"></p>

截图使用模拟数据。项目是基于 [Songloft](https://github.com/songloft-org/songloft) 和 [MIoT](https://github.com/songloft-org/songloft-plugin-miot) 的非官方社区扩展。

## 可以做什么

- 从手机上传自有音频或视频。FFmpeg 优先复制兼容音轨，其他情况转为 FLAC，无法恢复源文件已损失的音质。
- 给曲目起别名、打标签、加入歌单，按歌单或标签播放。支持睡眠定时、暂停、停止、最近播放和收藏。
- 在设置里模拟口令，检查是本地点播、小爱响应还是角色对话。普通点歌无需配置大模型。
- 选配 AI 伙伴、连续对话、家庭偏好、历史和用量统计。费用为按配置单价计算的估值。

## 安装 Beta

本版面向已有 Songloft 的 Linux 用户。需要同一网络命名空间、可写的本地音乐目录、Docker Compose 和 HTTPS 反向代理。请先用测试曲库，尤其要避免直接覆盖现有插件。

1. [备份并安装家庭版插件](docs/install.md)，连接受管音箱。
2. 从本仓库根目录执行以下命令，配置目录、服务地址和非 root 用户。

~~~sh
cp .env.example .env
# 编辑 .env，按部署说明创建数据目录并检查权限
docker compose config --quiet
docker compose up -d --build
~~~

3. 在 HTTPS 站点加入 [Nginx 片段](deploy/home.conf)。访问站点的 `/home/`，用指定 Songloft 账号的密码登录。首次登录有受管设备时自动配对。
4. 到内容库上传自己的音频，添加别名。在设置的语音预览中分别测试点播、天气和一个不存在的名称，然后再对音箱说话。

## 兼容范围

| 组件 | 首个候选版本 |
| --- | --- |
| Home | 0.1.0-beta，基于移动端 110 |
| 家庭插件 | [2026.12.29.109](https://github.com/zhaodongxx/songloft-plugin-miot/commit/84f907c38fcb166226d8f6010709aca73fe1c5af)，替换同名 miot 入口 |
| 运行时 | Python 3.12、FFmpeg、SQLite、Linux host 网络 |
| 设备 | 以小米智能音箱 Pro 为开发目标，其他型号待验证 |

家庭版依赖小米云端。原生回答可能先响，设备回执不能证明完全静音。网页使用音箱音量面板，不能接管 iPhone 实体键。插件停止工作或未配对时，家庭点播不能保证生效。新版容器与插件组合仍需独立实机验收。

[参与测试](CONTRIBUTING.md) · [版本记录](CHANGELOG.md) · [Apache-2.0](LICENSE)
