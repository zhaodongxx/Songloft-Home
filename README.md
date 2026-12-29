<p align="center"><img src="frontend/mark.svg" width="72" alt=""></p>
<h1 align="center">Songloft Home</h1>
<p align="center"><strong>让小爱音箱成为孩子的私人故事机。</strong><br>给小米音箱用的家庭音频库，支持绘本、儿歌、睡前歌单和可选的 AI 伙伴。</p>
<p align="center"><a href="#怎么安装">开始使用</a> · <a href="https://github.com/zhaodongxx/Songloft-Home/releases/latest">下载安装包</a> · <a href="docs/install.md">部署指南</a> · <a href="README.en.md">English</a></p>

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

你需要一台运行 Docker Compose v2 和 Python 3 的 Linux 主机、一台兼容的小米音箱，以及音箱能访问的音乐服务地址。普通点播不需要 AI 密钥。

从 [Releases](https://github.com/zhaodongxx/Songloft-Home/releases) 下载 **songloft-home.zip** 并解压。这个包里已经有配套插件。开发版可从 [Actions](https://github.com/zhaodongxx/Songloft-Home/actions/workflows/check.yml) 下载成功运行的 songloft-home 产物，解开外层后再解压同名安装包。

### 第一次使用

在解压目录中执行以下命令，按提示设置管理员密码。

```sh
python3 deploy/install.py
```

1. 等待曲库、插件和 Home 启动。打开服务器本机的 [Songloft](http://localhost:58091)，用 admin 和刚设置的密码登录。按下方指南设置音箱能访问的服务器地址，再在「插件管理 → 家庭音箱」绑定小米账号和音箱。
2. 打开 [Home](http://localhost:58193/home/)，用相同密码登录。选中音箱，按需勾选语音点播，启用家庭模式。
3. 在内容库上传第一段录音，用手机试播。需要语音时，再试一句「播放毛毛虫」。

**在手机或远程服务器使用？** 上面的 localhost 只代表服务器本机。默认不向局域网或公网开放端口。请按[安装指南](docs/install.md#远程访问与音箱取流)配置 HTTPS 和音箱的取流地址。

### 已经有 Songloft

保留现有曲库。先备份原插件和数据，用包内的 miot.jsplugin.zip 替换原插件，再按[已有服务接入步骤](docs/install.md#接入已有-songloft)准备环境变量并启动 Home。不要再启动一套曲库。

## 常见问题

**小爱会接管所有问题吗？** 家庭模式按匹配结果分流。家居控制、天气和没有可靠匹配的请求留给小爱。小米云可能先发声，具体表现取决于设备和固件。

**需要一直开着手机吗？** 不需要。插件会保留 Home 同步的别名和规则。改完曲库可以在「设置 → 家庭模式」重新同步。

**怎么关闭？** 在「设置 → 家庭模式」关闭同步以恢复插件原有指令。要停止读取对话，请在语音助手中单独关闭监听。

## 项目说明

Home 与 [小米音箱插件](plugins/miot) 在这里统一构建和发布。[Songloft](https://github.com/songloft-org/songloft) 提供底层曲库。感谢 [MIoT 原作者](https://github.com/songloft-org/songloft-plugin-miot) 和社区贡献者。本项目为非官方社区扩展。

[安装与升级](docs/install.md) · [隐私与安全](SECURITY.md) · [开发与来源](CONTRIBUTING.md) · [更新记录](CHANGELOG.md) · [许可证](LICENSE)
