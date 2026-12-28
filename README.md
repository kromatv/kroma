<div align="center">

<br/>

<picture>
<source media="(prefers-color-scheme: dark)" srcset=".github/assets/kroma-lockup-ivory.svg">
<img src=".github/assets/kroma-lockup-ink.svg" alt="KROMA" width="300">
</picture>

<h3>Your own streaming service</h3>

<p>
KROMA turns the films and series you own into an app for your television,
your phone and every other screen. It is free, and it runs on a computer you already have.
</p>

<p>
<a href="https://kroma.tv">Website</a> ·
<a href="https://demo.kroma.tv">Try the television app</a> ·
<a href="#get-started">Install</a> ·
<a href="docs/setup/README.md">Setup guides</a> ·
<a href="BETA.md">Join the beta</a> ·
<a href="https://kroma.tv/sponsor">Sponsor</a>
</p>

<img src="docs/readme/devices.webp" alt="KROMA open on a television, a laptop, a tablet and a phone, between two Kromies: one waves in 3D glasses, the other brought popcorn" width="100%">

<br/>
<br/>

[![Release](https://img.shields.io/github/v/release/kromatv/kroma?style=flat-square&color=F4B642&labelColor=0A0A0C)](https://github.com/kromatv/kroma/releases) [![License: AGPL-3.0](https://img.shields.io/badge/License-AGPL--3.0-F4B642.svg?style=flat-square&labelColor=0A0A0C)](LICENSE) [![CI](https://github.com/kromatv/kroma/actions/workflows/ci.yml/badge.svg)](https://github.com/kromatv/kroma/actions/workflows/ci.yml) [![Quality Gate](https://sonarcloud.io/api/project_badges/measure?project=kromatv_kroma&metric=alert_status)](https://sonarcloud.io/summary/new_code?id=kromatv_kroma) [![Coverage](https://sonarcloud.io/api/project_badges/measure?project=kromatv_kroma&metric=coverage)](https://sonarcloud.io/component_measures?id=kromatv_kroma&metric=coverage)

</div>

## One server for the whole house

<p><img src="docs/readme/house.webp" alt="A house cut open. Lines of light go from a NAS that runs KROMA to the television in the living room, a tablet in the child's room, a laptop in the bedroom and a phone on a bench outside" width="100%"></p>

Install KROMA on a machine you can leave on, and every screen at home plays from
it. So does your phone when you are out.

There is an app for iPhone, iPad and Android, for Samsung, LG, Apple TV,
Android TV and Fire TV, and for macOS, Windows, Linux and the Steam Deck. Any browser works
too. A television shows a code, you type it on your phone, and it is signed in:
no password to spell with a remote.

## Made for the people who live with it

<table>
<tr>
<td width="50%" valign="top">
<img src="docs/readme/profiles.webp" alt="Four Kromies on lit steps, each under the poster of a different film" width="100%">
<br/>
<b>A profile for each person</b><br/>
Everyone has their own list, their own progress and their own suggestions. A PIN locks a profile, and children get one that only shows what suits their age.
</td>
<td width="50%" valign="top">
<img src="docs/readme/onward.webp" alt="A film stopped on a television, playing on from the same second on the phone in front of it" width="100%">
<br/>
<b>Stop here, finish there</b><br/>
Stop a film on the television and finish it on the phone. KROMA remembers where each person was, on every device.
</td>
</tr>
<tr>
<td valign="top">
<img src="docs/readme/mood.webp" alt="Two Kromies on the floor before a film, between two lamps turned low" width="100%">
<br/>
<b>The lights go down when the film starts</b><br/>
With the Lights module, the Philips Hue lamps of the room dim at the first image, come up a little when you pause, and return for the credits.
</td>
<td valign="top">
<img src="docs/readme/together.webp" alt="Two televisions in two homes show the same film, joined by an arc of light" width="100%">
<br/>
<b>The same film, in two houses</b><br/>
Watch with someone who is somewhere else. When one of you pauses, it pauses for everyone, and you can talk while it plays.
</td>
</tr>
<tr>
<td valign="top">
<img src="docs/readme/plane.webp" alt="Kromies on a flight of KROMA Airlines, the first one with a film on a tablet" width="100%">
<br/>
<b>Take a film on the plane</b><br/>
Download it to your phone or your tablet, and it plays without a connection.
</td>
<td valign="top">
<img src="docs/readme/dashboard.webp" alt="A Kromie with glasses next to a laptop that shows the KROMA dashboard" width="100%">
<br/>
<b>See what it is doing</b><br/>
Who is watching, on which screen, and whether the file is sent as it is or converted. The history, the storage and the logs are there too.
</td>
</tr>
</table>

## The server behind it

- **It sends the original file.** When a screen can decode a file, 10-bit and HDR
  included, KROMA sends it untouched and the processor of the NAS stays idle.
  When it cannot, KROMA converts that one stream while it plays, on the graphics
  chip if the machine has one.
- **It reads your folders as they are.** The scanner tells films from series by
  their file names, groups episodes into seasons and fetches the artwork. No file
  is moved or renamed.
- **It is one program.** Rust, axum and SQLite in a single binary. There is no
  database server and no second container to run beside it.
- **It stays at your place.** There is no KROMA account. Your films, your
  profiles and what you watch stay on your machine. Once a day a server sends
  [anonymous totals](docs/anonymous-stats.md), and one switch turns that off.

## Get started

<p><img src="docs/readme/machines.webp" alt="A NAS, a laptop and a small PC: any of them can run KROMA" width="100%"></p>

KROMA is a server that holds your films and series, and apps that play them.
On a Linux computer or a NAS with Docker, one command starts the server:

```bash
docker run -d --name kroma --restart unless-stopped \
  -p 4040:4040 \
  -v kroma-data:/data \
  -v /srv/media:/media \
  ghcr.io/kromatv/kroma:latest
```

Replace `/srv/media` with the folder that holds your media. Then open
`http://SERVER_IP:4040` from a browser on the same network, create your
account, and add your folders under `/media`.

The [setup guides](docs/setup/README.md) take you through the rest, step by
step:

| To do | Guide |
| --- | --- |
| Install the server | [Docker](docs/setup/docker.md) · [Synology](docs/setup/synology.md) · [QNAP, Unraid, TrueNAS](docs/setup/other-nas.md) |
| Give it your media | [Media folders and permissions](docs/setup/media-folders.md) · [First run](docs/setup/first-run.md) |
| Install the apps | [TVs](docs/setup/tv.md) · [Samsung](docs/setup/samsung-tv.md) · [LG](docs/setup/lg-tv.md) · [Android TV and Fire TV](docs/setup/android-tv.md) · [Apple TV](docs/setup/apple-tv.md) · [Phones](docs/setup/mobile.md) · [Computers](docs/setup/desktop.md) |
| Run it | [Hardware transcoding](docs/setup/hardware-transcoding.md) · [Remote access](docs/setup/network.md) · [Updates and backups](docs/setup/updates.md) · [Configuration](docs/setup/configuration.md) · [Troubleshooting](docs/setup/troubleshooting.md) |

The same guides are on [kroma.tv/docs](https://kroma.tv/docs), in English and
French. The apps are not in the stores yet: [BETA.md](BETA.md) explains how to
join the beta.

## Modules

<p><img src="docs/readme/juggler.webp" alt="A Kromie juggles with the icons of the KROMA modules" width="100%"></p>

A fresh install plays your files and sorts them. Everything else is a module you
add from **Server** > **Modules** in the app, in one click, and remove just as
easily. Each one releases on its own, independently of the server.

| Module | What it adds |
| --- | --- |
| Import | your libraries, your users and what each of them watched, from Plex, Jellyfin or Emby |
| Remote access | a public HTTPS address, on a port of your router or through KROMA's relay |
| Lights | the Philips Hue lamps of the room, and Home Assistant or a webhook told what plays |
| Whisper | subtitles written from the soundtrack, on the server itself |
| Embeddings | suggestions to your taste, themed rows and search by meaning |
| Trailers | a title's trailer, in the KROMA player |
| Acquisition | request a title, score the releases, grab the best one, import and rename it |
| Indexers | a native engine that runs the tracker definitions the community maintains |
| Torznab | the indexers you already run in Jackett, Prowlarr or another Torznab or Newznab service |
| Downloads | a torrent engine of its own, or the client you already run: qBittorrent, Transmission, SABnzbd or NZBGet |
| VPN | a WireGuard tunnel for the torrents, with a live leak test and a kill switch |
| Roku | the KROMA channel, installed on the Roku devices of your network |
| mDNS | the server announces itself on your network, so the apps find it |

A module runs inside the server as a WebAssembly component that reaches only what
it declared, and the server checks its sha256 before unpacking it. The official catalog is
[modules.kroma.tv](https://modules.kroma.tv). Operators can add their own.

### Write one

Everything a module needs is one npm package,
[`@kromatv/sdk`](https://www.npmjs.com/package/@kromatv/sdk): the SDK and the
design system as types, the Rust crates a module links, and the `kroma` CLI.
Bun 1.4 and a Rust toolchain with the `wasm32-wasip2` target are the only
requirements.

```bash
bunx @kromatv/sdk create            # a few questions, then a project ready to run
cd tv.acme.notes
bun run kroma dev                      # build, install on a server, rebuild on every save
bun run kroma check                    # manifest, types, clippy
bun run kroma build                    # dist/modules/tv.acme.notes.kmod
```

`module.json` is the manifest, `ui/src/module.tsx` the page the KROMA app
renders with its own design system, `server/` the component the server runs.
The page's runtime is the app's, injected when the module loads, so the
package holds types only; `kroma build` refuses an import the app does not
provide. `kroma dev` uploads a debug build to whichever server you signed in
to with `kroma login`, this machine or the NAS, and again on every save. With
no server running here, it starts a throwaway one from the published Docker
image and signs in to it. The authoring guide is
[modules/README.md](modules/README.md); how the package is built and released
is [docs/module-sdk-publishing.md](docs/module-sdk-publishing.md).

## Develop

You need [Bun](https://bun.sh) 1.4, Rust (installed by `rustup`, which reads
the pinned version), Node.js 22.12 or later, and ffmpeg.

```bash
bun install
bun run dev          # server on :4040, web app on :3000, Samsung TV shell on :5174
```

[CONTRIBUTING.md](CONTRIBUTING.md) sets up a development machine step by step
and lists the checks a pull request must pass.
[ARCHITECTURE.md](ARCHITECTURE.md) explains how the repository is shaped: a
layered Rust server, modules as WebAssembly components, one component library
and thin shells. Each package and client has its own README.

## Contributing

Issues and pull requests are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md)
and [CODE_STYLE.md](CODE_STYLE.md) first. Security reports go through
[SECURITY.md](SECURITY.md).

## Credits

<p><img src="docs/readme/family.webp" alt="The six Kromies side by side under beams of light in the colours of KROMA" width="100%"></p>

Every film on these screens is an open film by
[Blender Studio](https://studio.blender.org/films/), shared under
[Creative Commons Attribution](https://creativecommons.org/licenses/by/4.0/):
Big Buck Bunny, Caminandes, Charge, Coffee Run, Cosmos Laundromat, Elephants
Dream, Sintel, Spring, Sprite Fright, Wing It! and Tears of Steel. The pictures
are made in Blender too. The six above are the Kromies, and we wrote down
[how we made them](https://kroma.tv/blog/how-we-made-the-kromies). KROMA Airlines
does not exist.

## License

<div align="center">

[AGPL-3.0-or-later](LICENSE) © 2026 [KROMA](https://github.com/kromatv)

</div>

Run it, change it and share it freely. Whoever distributes KROMA, or lets people
use a modified version of it over a network, has to offer them its source under
the same license.

