# Songloft Home

A family audio library for Xiaomi speakers. Upload your recordings or extract audio from video, give stories spoken aliases and organize playlists on your phone. AI characters are optional.

[中文](README.md) · [Install and upgrade](docs/install.md) · [Privacy](SECURITY.md)

Download songloft-home.zip from [Releases](https://github.com/zhaodongxx/Songloft-Home/releases). The matching Xiaomi plugin is included.

- New installation on Linux with Docker Compose v2 and Python 3.9+ — run `python3 deploy/install.py`. Set a strong password, open localhost port 58091, configure a speaker-accessible Songloft URL, link Xiaomi and manage your speaker. Sign in at http://localhost:58193/home/ and follow the setup wizard. Ports default to loopback. Use HTTPS for your phone.
- Existing Songloft — back up the original plugin and settings, replace it with miot.jsplugin.zip, configure .env from .env.example and use `docker compose -f compose.existing.yaml up -d --build`. Never run two MIoT instances for the same speaker.

The [plugin](plugins/miot) caches synchronized profiles. Voice monitoring is optional and affects all managed speakers. Hardware behavior varies by firmware.
