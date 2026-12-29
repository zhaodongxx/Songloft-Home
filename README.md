<p align="center"><img src="frontend/mark.svg" width="72" alt=""></p>
<h1 align="center">Songloft Home</h1>
<p align="center"><strong>手机整理故事，小爱负责播放。</strong><br>给小米音箱用的家庭音频库，支持绘本、儿歌、睡前歌单和可选的 AI 伙伴。</p>
<p align="center"><a href="#怎么安装">开始使用</a> · <a href="https://github.com/zhaodongxx/songloft-plugin-miot/tree/home/realtime">小米插件</a> · <a href="docs/install.md">部署指南</a> · <a href="README.en.md">English</a></p>

孩子记不住《饥饿的毛毛虫》的全名，只会说“毛毛虫”。你可以在手机上给录音加个别名，下次孩子说 **“小爱同学，播放毛毛虫”**，音箱就能优先从家里的曲库找这段录音。

<p align="center"><img src="docs/tags.png" alt="按绘本标签筛选，整组播放或点选单曲" width="40%">&nbsp;&nbsp;<img src="docs/player.png" alt="控制音箱、调整音量、查看接下来的故事" width="40%"></p>
<p align="center"><sub>内容库与播放详情 · 使用模拟数据，适配手机浏览器</sub></p>

## 一段故事，三步就能点播

1. **上传**　打开「内容库 → 全部音频」，选一份自己的音频或视频。视频会自动提取音轨，支持的编码直接复制，其他格式转为 FLAC。
2. **起名**　单文件入库后直接修改标题和别名，打上「绘本」「睡前」等标签。一段录音可以同时出现在多个歌单。
3. **开口说**　在「设置 → 家庭模式」启用并同步。先用语音预览检查匹配，再对音箱说话。睡前也可以用手机设置播完一首就停。

| 你说 | 家庭模式如何处理 |
| --- | --- |
| 播放毛毛虫 | 用别名找本地录音 |
| 我要听绘本 | 匹配歌单或标签，按组播放 |
| 播放一首家里没有的歌 | 没有可靠匹配时交还小爱 |
| 关客厅灯、明天天气怎么样 | 保留小爱原生响应 |
| 小智，毛毛虫为什么能变成蝴蝶 | 开启 AI 并配置角色后，交给对应角色回答 |

普通点播不需要大模型。角色名字、提示词和连续对话可以单独设置。使用分析可查看最近收听、未命中点播和 AI 用量估算。

## 怎么安装

**先选你需要的功能。** 两种方式都需要已有的 [Songloft](https://github.com/songloft-org/songloft) 和兼容的小米音箱。

| 我想做什么 | 安装什么 |
| --- | --- |
| 使用原插件页面、音箱控制和原有语音指令 | 只装 [家庭增强插件](https://github.com/zhaodongxx/songloft-plugin-miot/tree/home/realtime)，无需 Home |
| 用手机上传、设别名、管理角色和查看收听统计 | 再安装本仓库的 Home，按需启用家庭模式 |

> **已有官方 MIoT 插件？** 家庭版使用相同的 miot 入口。请先备份插件包和配置，再替换安装。两版不能同时启用。建议先在测试环境验证你的型号和固件。

### ① 安装插件

在 [自动构建列表](https://github.com/zhaodongxx/Songloft-Home/actions/workflows/check.yml) 中打开本版本成功的运行，登录 GitHub 后下载 **miot-home** 构建产物。解开外层压缩包，把里面的 **miot.jsplugin.zip** 原样上传到 Songloft 插件管理页。没有 GitHub 账号可按[源码构建步骤](docs/install.md)操作。

确认受管音箱可用，先测试原有播放和语音控制。只需要插件的用户到这里就可以了。

### ② 可选安装手机端

准备一台 Linux 主机、Docker Compose、可写的音乐目录和 HTTPS 反向代理。Home 需要能访问 Songloft API 和同一份音乐文件。

~~~sh
git clone https://github.com/zhaodongxx/Songloft-Home.git
cd Songloft-Home
cp .env.example .env
# 按部署指南修改 .env，创建状态目录并确认音乐目录权限
docker compose config --quiet
docker compose up -d --build
~~~

按[部署指南](docs/install.md)配置反向代理，在手机访问站点的 `/home/`。用指定 Songloft 账号密码登录，打开「设置 → 家庭模式 → 启用并同步」。

## 关掉 Home，还能听吗？

**可以。** Home 主动把家庭配置和曲目索引写入插件，音箱收到指令时由插件直接读取自己的存储和 Songloft 曲库。音频文件只保留在 Songloft。插件不访问 Home，也不需要填写 Home 地址。

- **停止 Home 服务**　已同步的别名、标签和角色继续生效。手机管理入口暂不可用。Songloft、小米服务和所选的 AI 服务仍需正常运行。
- **改了曲库**　打开 Home 刷新，或在家庭模式里点「重新同步」。未同步的新增内容可能无法按别名点播。
- **想恢复原有语音行为**　在停掉 Home 前点「关闭家庭模式」。插件清除已发布的配置，恢复上游指令分发。Home 中的资料继续保留。

## 版本与已知限制

Home **0.2.0-beta** 配套 [家庭插件 2026.12.29.110](https://github.com/zhaodongxx/songloft-plugin-miot/commit/cfefbaabfb2fa82c07788e48f78051b055683a33)。升级旧版请阅读[迁移说明](CHANGELOG.md)。

- 小米智能音箱 Pro 是主要开发目标。小米云可能先开始回答，不同固件的打断和续播表现需要实测。
- Home 为单管理账号设计。只开放 HTTPS 下的 /home/。语音识别依赖小米服务，AI 角色可选。详见[隐私说明](SECURITY.md)。
- 插件暂存最近 720 条事件，优先保留对话用量和分流记录。长期关闭 Home 或插件异常退出可能缺少部分收听统计。费用按配置估算。

感谢 [Songloft](https://github.com/songloft-org/songloft) 与 [官方 MIoT 插件](https://github.com/songloft-org/songloft-plugin-miot) 提供音乐服务和设备能力。本项目为非官方社区扩展。欢迎[反馈设备兼容性](CONTRIBUTING.md) · [Apache-2.0](LICENSE)
