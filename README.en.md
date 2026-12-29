# Songloft Home

A community extension for families who use Songloft and Xiaomi smart speakers. Upload your own recordings or extract audio from a video, give tracks short spoken aliases, and play stories by name or tag. Optional AI characters respond to custom names. Native home controls and weather stay with Xiaomi.

[Chinese guide](README.md) · [Installation](docs/install.md) · [Privacy](SECURITY.md)

This beta requires an existing Linux Songloft installation, the matching [community MIoT fork](https://github.com/zhaodongxx/songloft-plugin-miot/tree/home/realtime), a shared host network namespace, writable media paths and an HTTPS reverse proxy. Back up the original plugin first. Configure .env from .env.example, run docker compose up -d --build and add deploy/home.conf to an HTTPS server. Never expose /internal/. Sign in at /home/ after managing a speaker in the plugin. Test with a disposable library. Native speech may start before the local track takes over.
