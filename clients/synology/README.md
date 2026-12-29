# KROMA Synology package (`.spk`)

One self-contained package per arch: **x86_64** (Intel and AMD, DSM 7.0+) and
**aarch64** (the `armv8` models: rtd1296, rtd1619b, armada37xx, DSM 7.2+). It installs a single process that
serves the **API + streaming _and_ the web UI** on one port, plus a bundled static
**ffmpeg/ffprobe**. No Node, no extra dependencies.

```
kroma-<version>-<x86_64|aarch64>.spk
 └ /var/packages/kroma/target/
     ├ bin/kroma-server     # Rust: API + streaming + serves the web SPA
     ├ web/                # the static web SPA (served on the same origin)
     └ ffmpeg/{ffmpeg,ffprobe}
```

## Build the package (on your Mac/Linux)

Prereqs: **Docker** (used to cross-compile a static musl binary no host
Rust cross-toolchain needed), **bun**, and `curl`.

```bash
clients/synology/build.sh 0.1.0
# → clients/synology/dist/kroma-0.1.0.<build>-x86_64.spk
SPK_ARCH=aarch64 clients/synology/build.sh 0.1.0
# → clients/synology/dist/kroma-0.1.0.<build>-aarch64.spk
```

The script: builds the web SPA → cross-compiles `kroma-server` to
`<arch>-unknown-linux-musl` in a Docker musl image → fetches the ffmpeg pinned in
`ffmpeg.lock` (`fetch-ffmpeg.sh`) → assembles the `.spk`, its `package.tgz` packed
with xz.

That ffmpeg is ours: `ffmpeg/` holds the recipe (only the codecs, formats and
filters the server and its modules invoke), `.github/workflows/ffmpeg.yml` builds
it for both arches in BtbN's builder image, runs `ffmpeg/check.sh` (the commands
KROMA gives ffmpeg) against it, and publishes a `vendor-ffmpeg-kroma-*` release.
Moving `ffmpeg.lock` onto a new one is a PR. A feature that needs a codec or a
filter the recipe leaves out adds it to `configure.args` and a line to `check.sh`.
The name is the one `./configure --list-encoders` prints, which is not always the
one a command uses: the encoder `-c:s mov_text` is `movtext` there. The build stops
on a name that enables nothing. Re-run faster with `SKIP_WEB=1` / `SKIP_RUST=1`.

## Installing it

How a user installs the package, grants the `kroma` user access to their
shared folders and updates it is in
[Install KROMA on a Synology NAS](../../docs/setup/synology.md). Facts that
guide relies on, which the package below has to keep true:

- The package source is a Cloudflare Worker (`apps/packages`, served at
  `https://packages.kroma.tv`) that offers the latest release and the newest
  canary, read live from the GitHub Releases API. GitHub refuses many requests
  without a token, so the Worker also carries the stable package of its last
  deploy. `deploy.yml` starts `repo-worker.yml` when it publishes a release, so
  every NAS is offered it at once. The `.spk` itself stays on the GitHub
  Release. Opening the URL in a browser shows a landing page with what is
  offered. With *Settings > General > beta packages* on, DSM rides whichever
  channel is newest: a canary uses a 4th feature segment, so it outranks its
  stable base until the next tag.
- DSM 7 has no trust level setting: Package Center warns about any package
  Synology did not sign, and the user confirms. DSM 7 also never runs an
  unsigned package as root, so `conf/privilege` cannot make the package read
  every share by itself.
- The package runs as the `kroma` user (`"run-as": "package"`), which has no
  access to shared folders until the user grants it in Control Panel.
- The wizard writes `var/kroma.conf`, which the service script sources. A
  variable added there by hand needs `export` to reach the server.

The generator for a static catalog still exists, for anyone who wants to host
one: `bun run --filter @kromatv/synology-repo gen` (see that package's README).

## Hardware transcoding (Intel models)

Most playback is direct play and re-encodes nothing. What costs CPU is a source
the player's decoder refuses, say a 4K frame going to a 1080p-only decoder, and
on a NAS one such stream will take the whole box.

Every Intel Synology (DS918+, DS920+, DS423+, DS220+ …) has a QuickSync encoder
that does the same job at a few percent CPU. Reaching it takes three things, and
the package carries all of them:

- an ffmpeg built with VAAPI (`ffmpeg.lock`);
- libva and Intel's i965 driver beside it (`ffmpeg/lib`, `ffmpeg/dri`, from
  Debian bookworm, whose glibc is DSM 7's). The ffmpeg loads libva from the
  host, and DSM has none: until the package shipped its own, every test encode
  died on `libva-drm.so.2` and the box transcoded on the CPU;
- the `videodriver` group, joined at install (`conf/privilege`), which is what
  opens `/dev/dri/renderD128`.

Check what your box settled on after an upgrade:

```bash
grep 'video re-encodes' /var/packages/kroma/var/kroma.log
```

`accel=vaapi` or `accel=qsv` means it is on the iGPU. `run on the CPU` names the
reason. The usual one on a model with no iGPU (the Ryzen units: DS923+, DS1522+,
DS723+) is that there is genuinely nothing to use, and playback of a 4K source to
a 1080p-only device will remain slow. Direct play to a capable client is the
answer there.

VA-API also needs a driver. DSM does not always carry one; SynoCommunity's
`synocli-videodriver` package installs it where it is missing, and the service
picks it up from `/var/packages/synocli-videodriver/target/lib` on restart.

## Notes
- **ARM:** the aarch64 package needs DSM 7.2, the first with the glibc (2.28+)
  the pinned ffmpeg links against. It carries no VA-API driver and joins no
  `videodriver` group, so an ARM model transcodes on its CPU. 32-bit ARM
  (`armv7`: DS216j, DS218j ...) has no package: BtbN's builder, which builds our
  ffmpeg, has no armv7 target, and wasmtime's compiler has no 32-bit ARM backend
  for the modules.
- **Libraries:** the wizard's Movies/TV Shows fields only seed the first two
  libraries. Everything else lives in the web admin under **Sources**.
- Data (SQLite DB, image cache, logs) lives in `/var/packages/kroma/var/data` by
  default (or the optional data folder you chose in the wizard) and survives
  upgrades.

## Publishing a release (and how updates work)

One workflow owns the whole server deliverable: `.github/workflows/synology.yml`.
A `vX.Y.Z` tag builds the stable `.spk` and attaches it (+ a `<spk>.info.json`
sidecar with version/md5/size, read by the dynamic source) to that GitHub
Release; a push to `main` that touches server/web/shared code builds the canary
`.spk` of each arch, in two parallel jobs, into the rolling `canary` prerelease.
The aarch64 one is published only beside the x86_64 one of the same build. The
same run then assembles the multi-arch **Docker image** from the two `.spk`
payloads, with no second compile, and pushes it to ghcr. The dynamic worker
source needs nothing: it reads the releases live and serves each NAS the
package of its arch.

The target dirs are cached between runs (`synology-v4-*` and
`synology-aarch64-v1-*` caches): the musl
one, and `server/target/release`, where a `--target` build keeps its build
scripts and proc macros. The cross image is digest-pinned, so a warm push
build compiles only the server's own crates, then spends about seven minutes
in the release profile's fat LTO. The full client fleet (desktop + TV) ships from
`.github/workflows/release.yml` on every push to `main`, onto its own `canary`
tag. Modules release separately, from [kromatv/modules](https://github.com/kromatv/modules).

To iterate on the store landing page without a build, run
`bun run --filter @kromatv/synology-repo preview` (live-reload, with
`CATALOG_BETA=true` for the canary variant).

**Version rule (do not regress this):** DSM installs a `.spk` over an existing one
only when the version is **strictly greater**; otherwise it refuses with the
misleading `4521 "invalid file format"`. DSM's manual-install check compares the
dotted **feature** version and IGNORES the `-build` suffix (proven on a real NAS:
two `0.1.2-<build>` spks read as "same version already installed"). So `build.sh`
stamps `X.Y.Z.BUILD`, with `BUILD` a **4th feature segment** (minutes since 2020,
monotonic), so every build is strictly newer, including the tag-less **canaries**
that share the same `X.Y.Z`. An earlier commit broke this by
shrinking that segment `0.1.3.<minutes>` (~3.4M) &rarr; `0.1.3.<days>` (~2.4k), so
any NAS with the big-numbered build saw every new build as a **downgrade** and
rejected it forever. Two rules: (1) the base was bumped to `0.1.4` so it outranks
every poisoned `0.1.3.*` at the micro segment; (2) **never shrink the counter's
magnitude** the version number must only ever go up.
