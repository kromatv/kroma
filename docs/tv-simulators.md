# The Samsung and LG simulators

The native TV app (`clients/tv-native`) runs on a simulated Samsung or LG
television, on a Mac, Linux or Windows computer, with its real C++ runtime, the
remote's keys and real video. The runtime is a program of the computer: no VM,
no emulator, and no display or GPU needed, so it runs in a container too.

```bash
bun run simulate:tizen --no-logs                          # Samsung
bun run simulate:webos --no-logs                          # LG
```

It needs macOS 14 or later, Windows 10 version 1809 or later, or Linux. On
Debian and Ubuntu, `clients/tv-native/scripts/simulator/install-packages.sh`
installs the few packages it runs with. To play films it needs libmpv, which is
`brew install mpv` on a Mac and `libmpv-2.dll` in a directory of the `PATH` on
Windows.

Each command signs the TV in to the public demo, bundles the app and starts it:
about half a minute, nearly all of it the bundle. Without `--no-logs` it goes
on printing the app's logs until Ctrl+C.

| Flag | What it does |
| --- | --- |
| `--server <url> --account <name>` | Signs in to another server, with `--password` or `KROMA_PASSWORD`. |
| `--keep-session` | Leaves the TV signed in, or signed out, as it is. |
| `--tv <year>` | Behaves as a TV of that model year, 2018 to 2026: a TV's speed, its system version and the codecs it refuses. |
| `--bundle <file>` | Starts a bundle made before, in two seconds: `webos/build/bundle/index.webos.hbc` or `tizen/build/bundle/index.tizen.hbc`, as a path from `clients/tv-native`. |
| `--gui` | Also shows the TV in a window, where the keyboard is the remote. |
| `--dev-server <url>` | Loads the JavaScript from `bunx expo start`, with Fast Refresh. |
| `--instance <name>` | A second TV beside the first, with its own screen and data. |

Without `--tv` the app runs at the computer's own speed, which is right for
trying a feature. With it, a slow list or a late focus shows as it would in a
living room:

```bash
bun run simulate:tizen --no-logs --tv 2021
```

## Driving it

From `clients/tv-native`, with `tizen` or `webos`:

```bash
bunx rn-tv webos simulator key Down Down Enter      # the remote: Back, Play, Red...
bunx rn-tv webos simulator screenshot --out /tmp/tv.png
bunx rn-tv webos simulator logs -n 50
bunx rn-tv webos simulator open-url kroma://item/<id>
bunx rn-tv webos simulator perf --duration 20       # frame times, threads, heap
bunx rn-tv webos simulator crash                    # the last native crash
bunx rn-tv webos simulator stop
```

`bunx rn-tv webos simulator --help` lists the rest. A simulated TV signed in to
a server you administer also answers the two routes of
[Inspecting a screen](inspecting-a-screen.md), which say what is on it and where
the focus is.

## Where its runtime comes from

The C++ runtime takes about twenty minutes to compile. `tv-simulators.yml`
compiles it on every push to `main` that changes the app's native code, for
Apple silicon, for Linux on x86-64 and aarch64, and for Windows on x86-64, and
publishes it on the `vendor-tv-simulators` release, which `simulatorRuntimes`
in `clients/tv-native/app.json` names. The simulator downloads the one for the
native code of its checkout, about 15 MB.

A branch that changes native code, or that upgrades a native dependency, has
none published. The simulator then compiles it, which takes the compilers:
`install-packages.sh all` on Debian or Ubuntu, Xcode's command line tools, CMake
and Ninja on a Mac. Windows compiles none: pack one on Linux or in WSL, from
`clients/tv-native`, and start it with `--runtime <archive>`.

```bash
bunx rn-tv tizen simulator pack --for windows-x64 --out .
```

## What it does not show

The layout, the focus, the keys, the player's behaviour and the app's own code
are the TV's. These are not:

- **Speed**, unless `--tv` asks for it. Even then it is an average, read on one
  Samsung TV of 2024: memory, storage and the GPU are the computer's.
- **Decoders.** The player refuses the codecs the TV lists nowhere, such as DTS
  on Samsung, and plays every other file, in software. A TV can still refuse one
  for its container, its profile or its size.
- **The TV's own services**: its keyboard, its voice engine, its launcher.

Check those on a TV before saying they work.
