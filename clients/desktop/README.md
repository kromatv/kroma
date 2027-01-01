# @kromatv/desktop

KROMA's native desktop client: a [Tauri](https://tauri.app) shell over the shared
`@kromatv/tv` 10-foot experience, with native mpv playback and a gamepad input bridge.
The Steam Deck is the primary target, shipped as an AppImage, but the same shell is a
native Linux app and the architecture is not Deck-specific.

## Architecture (why mpv)

Modelled on how Jellyfin Media Player runs on the Deck: the web UI renders in the app
window, but video is decoded by a native mpv process rather than by the browser. mpv
hardware-decodes HEVC (incl. 10-bit) and surround audio via VA-API, sidestepping the
weak/gated HEVC support of a Linux webview. This is KROMA's "server just sends bytes, the
client decodes" model, the desktop analog of the Tizen build's AVPlay.

It rides KROMA's existing player-engine seam:

- `selectEngine` (in `@kromatv/core`) returns `desktop-mpv` for the `desktop` platform.
- `MpvEngine` (in `@kromatv/tv`) implements the same `TvEngine` interface as
  `AvplayEngine` / `HtmlEngine`: direct-play the original file, native seeks, in-place
  audio switching (`aid`), with a direct→HLS-master fallback for anything mpv can't demux.
- The Rust shell (`src-tauri/`) launches mpv once (idle, fullscreen, `hwdec=auto-safe`,
  `vo=gpu-next`) and bridges its JSON IPC to the webview: two commands (`mpv_load`,
  `mpv_command`) and forwarded property/lifecycle events (`mpv://property`,
  `mpv://file-loaded`, `mpv://end-file`). No libmpv build dependency: it drives the
  mpv binary over a unix socket.

**Compositing:** one window. The shell creates a native X11 child window inside the
Tauri window (the *plane*, `src-tauri/src/plane.rs`), black-backed, and hands its XID
to mpv as `--wid`. The plane is shaped (X SHAPE) to the picture's box minus the
chrome the page paints over it (`src/video-hole.ts` measures that every frame), so
the page shows everywhere else and the two never need alpha: WebKitGTK ignores it
anyway. The window is opaque and never kept above anything.

### Playback per OS

The client uses the best native decoder for each platform, via the same `TvEngine` seam:

- **Linux / Steam Deck: native mpv** (VA-API HW decode). The Linux webview can't do
  HEVC, so mpv is essential. mpv is gated to Linux (`#[cfg(target_os = "linux")]`).
- **macOS: in-webview `<video>`** (`HtmlEngine`). WKWebView decodes HEVC via
  VideoToolbox, so no mpv is spawned and the app stays a single, normal window.
  `detectTvEnv` reports macOS Tauri as Safari-class so codec selection is correct.
- **Windows: libmpv, inside the app** (D3D11 HW decode). mpv draws in a child window
  under the page, so the page has no background of its own (`backgroundColor` in
  `tauri.windows.conf.json`): WebView2 would paint white over the film. The window
  stays opaque, and black until the page is there.

So on macOS you are testing the full UI, gamepad and `<video>` playback. The mpv engine
is exercised on Linux and the Deck, where it matters.

## Layout

```
clients/desktop/
  src/
    main.tsx      # installs the stage + gamepad bridge, mounts @kromatv/tv
    stage.ts      # scales the 1920x1080 TV canvas to the screen (transparent under Tauri)
    gamepad.ts    # Gamepad API -> the TV nav's synthetic key events (D-pad + stick)
  src-tauri/
    src/main.rs   # Tauri app: window + mpv lifecycle
    src/mpv.rs     # mpv process + JSON-IPC bridge (commands + forwarded events)
    tauri.conf.json, Cargo.toml, capabilities/
  scripts/kroma-kiosk.sh   # alternative: plain Chromium kiosk (no mpv), see below
```

The mpv engine itself lives with the shared player:
`packages/tv/src/features/playback/player/mpv-engine.ts`.

## Develop

Frontend only (in a desktop browser, no mpv):

```bash
bun run dev:desktop         # vite on :5178
```

Full app (Tauri window + mpv), on a Linux machine / the Deck with the toolchain:

```bash
cd clients/desktop
bun run tauri:dev           # builds the frontend, opens the Tauri window, launches mpv
```

Needs the [Tauri v2 prerequisites](https://v2.tauri.app/start/prerequisites/) (Rust +
WebKitGTK 4.1) and the mpv binary on PATH (dev only; release bundles carry their
own, see below).

## Build the AppImage

Only builds on Linux. Ubuntu 22.04 is the recommended base, the oldest with WebKitGTK
4.1, which keeps the AppImage's glibc floor low enough for SteamOS:

```bash
cd clients/desktop
./scripts/fetch-mpv.sh          # once: the kroma-mpv sidecar the bundle embeds
bun run tauri:build
# -> src-tauri/target/release/bundle/appimage/KROMA_0.1.0_amd64.AppImage
```

The Linux bundles embed a self-contained mpv (pkgforge-dev's "anylinux" mpv AppImage,
pinned + sha256-verified by `scripts/fetch-mpv.sh`) as the `kroma-mpv` Tauri sidecar
(`tauri.linux.conf.json` -> `bundle.externalBin`). It installs next to the KROMA binary
and is probed first at runtime, so SteamOS needs no mpv install; `KROMA_MPV` still
overrides, and system mpv (Flatpak/pacman/PATH) remains the fallback.

CI does this on every push to main (`.github/workflows/_release-desktop.yml`,
called by `release.yml`), and launches what each OS ships before uploading it:
the app from the mounted dmg, the AppImage under Xvfb, the app the NSIS
installer put down. One that dies within 20 seconds (`scripts/smoke-launch.sh`)
fails the build.

## Build on macOS (for local testing)

```bash
cd clients/desktop
bun run tauri:build:mac        # -> src-tauri/target/release/bundle/macos/KROMA.app
bun run tauri:build:mac:dmg    # also the styled .dmg, headless (see below)
```

CI builds one dmg, for Apple silicon, on `macos-15`. It embeds the libmpv
Homebrew installed on the runner, built for the runner's macOS, so the dmg
needs macOS 15 in practice. It does not declare it: `LSMinimumSystemVersion`
stays tauri's default.

There is no Intel dmg after 0.1.39. Homebrew no longer builds bottles for Intel
macOS, so `brew install mpv` on `macos-15-intel` compiled mpv's whole tree from
source and ran past the job's 60-minute limit.

`tauri:build:mac` produces a normal `.app` (opaque window, traffic lights, resize,
the KROMA icon) with no mpv process. The `.dmg` is never tauri's: its bundler skips
the Finder styling whenever `CI=true`, so every installer, local or released, comes
from `scripts/package-dmg-macos.sh`.

### The installer window

`dmg/` holds it. [dmgbuild](https://github.com/dmgbuild/dmgbuild) writes the
window's `.DS_Store` directly, so it runs headless, with no Finder and no
AppleScript; it is pinned by hash in `dmg/requirements.txt` and installed into a
throwaway venv (Python 3.10+).

- `background.svg` is the art, 640x432. Finder's 32 pt title bar sits inside
  the window bounds, so the bottom strip is bleed, not layout.
- `background.png` and `background@2x.png` are rendered from it with
  `bun run dmg:background` and committed; dmgbuild folds them into one HiDPI
  TIFF. Change the SVG, re-render, commit all three.
- `settings.py` places the icons over the art (`icon_locations`) and takes the
  window size from the 1x PNG.
- A custom background makes Finder draw icon labels in black whatever the
  appearance, which is why the icons sit on the light tray.
- The volume is named `KROMA <version>`: Finder caches a background per volume
  name, so a new version never opens with an old one's.

The script mounts the result and fails if the app, the Applications link, the
background, the `.DS_Store` or the volume icon is missing.

## Third-party notices

The frontend build writes `dist/THIRD-PARTY-NOTICES.txt` (the
`thirdPartyNotices` plugin in `@kromatv/bundler`): `licenses/native.txt`, the
notice for mpv and FFmpeg written by hand, then every crate the Rust program
links on the three desktop targets (read with `cargo metadata`), then every
installed package the bundle actually carries, each with its license text.
Each text appears once, under every package that ships it. The file is
embedded in the app with the rest of `dist`, and the release attaches it as
`KROMA-desktop-THIRD-PARTY-NOTICES.txt`. The same lists go to
`dist/third-party-licenses.json`, the shape the licenses page reads; see
[`docs/third-party-licenses.md`](../../docs/third-party-licenses.md).

On a laptop without cargo the Rust section is left out with a warning; under
CI that fails the build. Changing what is bundled under `src-tauri/bin` or
into the macOS Frameworks means updating `licenses/native.txt` by hand.

## Install on the Steam Deck

1. Copy `KROMA_*.AppImage` to the Deck and `chmod +x` it. (mpv is bundled inside;
   nothing else to install.)
2. In Desktop mode: Steam → Add a Non-Steam Game → Browse → pick the AppImage.
3. Launch it from Game Mode. Set the controller layout to Gamepad so the sticks and
   D-pad reach the app's Gamepad API. Point it at your KROMA server via the connect flow.

### Controls

| Control              | Action        |
| -------------------- | ------------- |
| D-pad / left stick   | Move focus    |
| A                    | Select / OK   |
| B / View             | Back          |
| X                    | Play / Pause  |
| L1 / L2              | Seek back     |
| R1 / R2              | Seek forward  |

Directions and seek auto-repeat while held; A/B/X are discrete. (This handles both
D-pad and stick, where JMP's client is stick-only.)

## AppImage post-processing (required)

CI runs `scripts/fix-appimage.sh` on every Linux AppImage after `tauri build`
(release.yml and desktop-autoupdate.yml; the autoupdate flow also re-signs and
patches `latest.json`). It fixes two bundler defects. Do the same for any
hand-built AppImage you distribute:

- **Over-bundled infra libs** (tauri-apps/tauri#15665): the default bundler
  sweeps the build host's `libwayland-*`, glib family, `libgst*`, `libnghttp2`
  etc. into `usr/lib`. On hosts newer than the builder (SteamOS 3.7+, Mesa 25+)
  the stale `libwayland-client` kills EGL ("Could not create default EGL
  display: EGL_BAD_PARAMETER"): WebKit aborts and no window appears. The script
  strips them; the system copies are drop-in compatible.
- **patchelf-corrupted mpv sidecar**: linuxdeploy patchelf's every executable
  in `usr/bin`, which corrupts the static-pie runtime of the `kroma-mpv`
  AppImage, so the bundled copy segfaults instantly on EVERY machine (all VO
  rungs "fail", `socket-timeout`). The script restores the pristine bytes from
  `src-tauri/bin/` (run `scripts/fetch-mpv.sh` first). The `.deb` is unaffected
  (no linuxdeploy pass; verified pristine).

The bundled mpv AppImage also ships a `get-yt-dlp.hook` (and a self-updater
hook) that pops a modal kdialog before mpv starts when yt-dlp is missing, which
blocks the IPC socket, times out every VO rung, and re-nags on each
re-spawn ("popup every 5s" on the Deck). KROMA never plays online video, so
`mpv.rs` neutralizes both: a no-op `yt-dlp` shim on the child's PATH (the hook
only probes it with `command -v`), `DISABLE_AUTO_UPDATES=1`, and `--ytdl=no`.

### Why `bundleMediaFramework` stays `false`

tauri-apps/tauri#4642 ("GStreamer element autoaudiosink not found", blank window)
is normally answered with `bundle.linux.appimage.bundleMediaFramework: true` plus
every GStreamer plugin installed on the build host. **Do not do that here.** It
would bake the runner's Ubuntu 22.04 GStreamer core *and* plugins into `usr/lib`
and pin `GST_PLUGIN_SYSTEM_PATH_1_0` at them, masking the host's newer copies:
the exact stale-infra-lib class that `fix-appimage.sh` exists to strip, and a
regression for the Deck. KROMA bundles no GStreamer at all and uses the host's,
which is what the strip list and the `main.rs` guard below already ensure.
`fix-appimage.sh` refuses to half-undo the flag if it is ever turned on.

Linux playback defaults to the native mpv engine, so this only affects the
`webview` / `remux` engines. The `.deb` covers them by depending on
`libwebkit2gtk-4.1-0`, which hard-depends on `gstreamer1.0-plugins-base` and
`gstreamer1.0-plugins-good` (the `autoaudiosink` provider) on every Debian and
Ubuntu suite. GTK3 is deliberately NOT listed: `libgtk-3-0` was renamed
`libgtk-3-0t64` in the time_t64 transition, so naming it directly would break
`apt install` on Ubuntu 24.04+; WebKit pulls the right one per suite.

Related in-app guards (also part of this fix): `main.rs` drops the stock
AppRun's stale `GST_PLUGIN_SYSTEM_PATH(_1_0)` export (else webview audio dies
with "GStreamer element autoaudiosink not found" AND the user's
`~/.cache/gstreamer-1.0` registry is rebuilt empty; if a broken build already
ran, delete that cache dir once); `mpv.rs` scrubs `LD_LIBRARY_PATH`/
`LD_PRELOAD`/`APPDIR` from the mpv child so the outer AppImage env can't
poison it.

## Known risks (validate on real hardware)

- **The plane under gamescope.** mpv's picture is an X11 child window shaped into
  the app window (see Compositing). Verified on the SteamOS 3.8 rootfs under KWin's
  X11 compositing; Game Mode's gamescope sees one toplevel, as it should.
- **mpv GPU context / EGL.** mpv's default `--vo=gpu-next` needs an EGL/GL context that
  aborts on some driver stacks (the Deck's KDE-Wayland *desktop* session: "Could not
  create default EGL display: EGL_BAD_PARAMETER", the same driver bug the webview dodges
  with `WEBKIT_DISABLE_DMABUF_RENDERER`). `mpv.rs` now walks a fallback ladder
  (`gpu-next` → `gpu-next`+Vulkan → `gpu`+GLX/X11 → software `x11`) and keeps the first
  rung whose IPC socket comes up; the winning args are printed as `KROMA: mpv up [...]`.
  Override with `KROMA_MPV_VO` (+ optional `KROMA_MPV_GPU_API` / `KROMA_MPV_GPU_CONTEXT`) to
  pin one output and skip the ladder.
- **HEVC via VA-API.** Expected to work on the APU; confirm no software-decode fallback
  kicks in on 10-bit HEVC.
- **HDR** is OLED-only (LCD Decks are SDR); a hardware limit, not ours.
- **Audio-track mapping** assumes mpv assigns `aid` 1,2,3… in file order (rendition R →
  `aid` R+1); verify on a multi-audio title.
- The `icons/icon.png` is a placeholder (upscaled from the webOS icon); replace with real
  art and re-run `bun run tauri:icon` before shipping.

## Fallback: plain Chromium kiosk (no mpv)

`scripts/kroma-kiosk.sh` serves the built frontend over http and opens it in a fullscreen
Chromium kiosk (add as a Non-Steam Game). This path uses the browser's own `<video>`
decode. Simpler, but it relies on Chromium-on-Linux HEVC, which is exactly what the mpv
build avoids. Kept as a quick stepping stone; the AppImage is the intended client.
