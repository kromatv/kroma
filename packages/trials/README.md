# @kromatv/trials

Goes through one list of what a person does with KROMA, on every app, from the packages of a build:
opening it, signing in, looking around, watching, and what happens when the server goes away. Each
check leaves a mark and a picture. The list itself is [`src/list.ts`](src/list.ts).

```bash
bun packages/trials/src/cli.ts samsung --packages packages --released released
bun packages/trials/src/report.ts trials --title 'KROMA 0.1.41' --build 79e611047
```

`--packages` is a folder of the artifacts of a Build & Release run and of its Synology run, as
`gh run download` leaves them. `--released` holds the files of the latest release, for the check of
the update. The server is the one of the Synology package, with a library of films made for the
trials: their picture carries a clock, so a check reads where a film is off the screen.

| App | How it is driven |
| --- | --- |
| `samsung`, `lg` | the bundle of the package on the simulators of react-native-tv, with their remote |
| `linux` | the AppImage on a screen of its own, with the keys of a keyboard |
| `windows` | the installer on a Windows computer, from the Linux beside it (`scripts/try-windows.sh`) |
| `mac` | the disk image on a Mac |
| `android`, `android-tv` | the APK on an emulator (`scripts/start-android.sh`) |
| `android-7`, `android-11`, `android-tablet` | the same on the oldest Android the app installs on, on one in between, and on a tablet |
| `android-tv-7`, `android-tv-7-1`, `android-tv-8`, `android-tv-8-1`, `android-tv-9` | the same on older televisions, each a plain image told that it is a television |
| `iphone`, `ipad`, `ipad-13`, `apple-tv` | the app built for Apple's simulators, on a Mac |
| `chrome`, `safari`, `firefox`, `chrome-phone` | the web app of the server in that browser |

`--only plays,resumes` goes through a part of the list. `.github/workflows/try-apps.yml` runs the
apps named in the message of a commit.
