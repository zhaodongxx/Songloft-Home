# Songloft Home

A community extension for families who use Songloft and Xiaomi smart speakers. Upload your own recordings or extract audio from a video, give tracks short spoken aliases, and play stories by name or tag. Optional AI characters respond to custom names. Native home controls and weather stay with Xiaomi.

[Chinese guide](README.md) · [Installation](docs/install.md) · [Privacy](SECURITY.md)

Install the [community MIoT plugin](https://github.com/zhaodongxx/songloft-plugin-miot/tree/home/realtime) on Songloft to use the stock voice dispatcher without Home. Back up the official plugin before replacing it. They use the same plugin ID.

For the optional management UI, configure .env from .env.example, mount the music directory at the same absolute path, run docker compose up -d --build on Linux and add deploy/home.conf to your HTTPS server. Visit /home/ and enable family mode in settings.

Home 0.2.0-beta pushes a profile to plugin 2026.12.29.110 and pulls usage events. No reverse connection is needed. Stopping Home preserves the last profile. Disable family mode before uninstalling Home to restore stock routing. Test on your own firmware before replacing a working setup.
