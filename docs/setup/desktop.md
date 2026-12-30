# Install KROMA on a computer

KROMA has an app for Macs with Apple silicon, Windows and Linux, including the
Steam Deck. It shows the same screens as the TV app and updates itself. You can
also skip the app: every KROMA server serves a web version at
`http://SERVER_IP:4040`.

Download the installer for your system from
[kroma.tv/download](https://kroma.tv/download). The installers are not signed
by Apple or Microsoft yet, so each system asks you to confirm the first time.

## macOS

The app needs a Mac with Apple silicon (M1 and later). To check your Mac, open
the Apple menu and select **About This Mac**. A **Chip** line means Apple
silicon. A **Processor** line means an Intel Mac.

KROMA no longer makes an app for Intel Macs. Version 0.1.39 is the last one.
If it is already on your Intel Mac, you can keep using it, but it does not
update any more. On any Intel Mac, you can use KROMA in Safari or another web
browser instead: see [Web browser](#web-browser).

1. Open `KROMA_VERSION_aarch64.dmg` and drag **KROMA** into **Applications**.
2. Open KROMA from **Applications**. macOS refuses to open it the first time.
3. Open **System Settings** > **Privacy & Security**, scroll down to the
   message about KROMA, and select **Open Anyway**.
4. Confirm with **Open**, and enter your password if asked.

macOS remembers the choice. Updates install without asking again.

If you prefer the terminal, this command does steps 2 to 4 at once:

```bash
xattr -dr com.apple.quarantine /Applications/KROMA.app
```

### Try the new Mac app

The new app of [Windows](#try-the-new-windows-app) runs on the Mac too. It draws
its screens on the graphics chip and plays films on the media engine, with no web
browser inside. It is in the **canary** channel only for now.

You need a Mac with Apple silicon and macOS 14 or later.

1. Open [kroma.tv/download?channel=canary](https://kroma.tv/download?channel=canary)
   on your Mac.
2. Select **macOS**, then **Try the new app**. The file is
   `KROMA-VERSION-arm64.dmg`.
3. Quit KROMA if it is open. Open the file, drag **KROMA** into
   **Applications**, and select **Replace**.
4. Open it as in steps 2 to 4 above.

You stay signed in when the KROMA you had was a canary build or 0.1.41 and
later. After an older one, sign in again: see
[Sign in on the TV](tv.md#sign-in-on-the-tv).

| Key | Action |
| --- | --- |
| Arrow keys | Move |
| Return | Select |
| Esc | Back |
| Space | Play or pause |
| Letters and digits | Type in the search and a PIN |
| Control + Command + F | Full screen, and back to the window |

The trackpad, a mouse and a game controller work too. The app downloads a new
build while you use it, and installs it when you quit it.

To go back, install the stable version from
[kroma.tv/download](https://kroma.tv/download) the same way. It still has your
sign-in.

If something goes wrong, tell us in the
[issues](https://github.com/kromatv/kroma/issues) and attach
`~/Library/Application Support/tv.kroma.desktop/logs/log.txt`.

## Windows

There are two files. Use `KROMA_VERSION_x64-setup.exe` unless your IT department
installs software for you, in which case they want the `.msi`.

1. Open the installer.
2. When Windows shows **Windows protected your PC**, select **More info**, then
   **Run anyway**.
3. Follow the installer.

KROMA updates itself from then on.

If Windows refuses with no **Run anyway** button, **Smart App Control** is on.
It blocks every unsigned app and has no exception for one app. Use the web
version in your browser instead.

### Try the new Windows app

KROMA for computers is getting a new app, which draws its screens on your graphics
card with no web browser inside. It is half the size, and it is the TV app you
know from a television. It is in the **canary** channel only for now, which holds
the newest build of KROMA.

You need Windows 10 or 11, 64-bit, with an Intel or AMD processor.

1. Open [kroma.tv/download?channel=canary](https://kroma.tv/download?channel=canary)
   on your computer.
2. Select **Windows**, then **Try the new app**. The file is
   `KROMA-VERSION-x64-setup.exe`.
3. Open it. When Windows shows **Windows protected your PC**, select
   **More info**, then **Run anyway**.

The installer asks nothing. It removes the KROMA app you have, puts the new one
in its place and opens it. You stay signed in when the KROMA you had was a canary
build or 0.1.41 and later. After an older one, sign in again: see
[Sign in on the TV](tv.md#sign-in-on-the-tv).

| Key | Action |
| --- | --- |
| Arrow keys | Move |
| Enter | Select |
| Esc | Back |
| Space | Play or pause |
| Letters and digits | Type in the search and a PIN |
| F11 | Full screen, and back to the window |

The mouse, a touch screen and a game controller work too. The app downloads a
new build while you use it, and installs it when you close it.

To go back, open **Settings** > **Apps** > **Installed apps**, remove **KROMA**,
and install the stable version from [kroma.tv/download](https://kroma.tv/download).

If something goes wrong, tell us in the
[issues](https://github.com/kromatv/kroma/issues) and attach
`%LOCALAPPDATA%\tv.kroma.app\logs\log.txt`.

## Linux

- On Debian and Ubuntu, install `KROMA_VERSION_amd64.deb`, for example with
  `sudo apt install ./KROMA_*_amd64.deb`.
- On any other distribution, use `KROMA_VERSION_amd64.AppImage`. Make it
  executable, then open it:

  ```bash
  chmod +x KROMA_*.AppImage
  ./KROMA_*.AppImage
  ```

KROMA plays video with mpv, which is inside the app: there is nothing else to
install.

### Try the new Linux app

The new app of [Windows](#try-the-new-windows-app) runs on Linux too. It is the
file of the [Steam Deck](steam-deck.md): it opens in a window on a desktop, and
fills the screen of a Deck. It is in the **canary** channel only for now.

You need a 64-bit Intel or AMD processor, and a distribution as recent as Ubuntu
24.04, Debian 13 or Fedora 40.

1. Open [kroma.tv/download?channel=canary](https://kroma.tv/download?channel=canary)
   on your computer.
2. Select **Linux**, then **Try the new app**. The file is
   `KROMA-VERSION-x86_64.AppImage`.
3. Make it executable, then open it:

   ```bash
   chmod +x KROMA-*-x86_64.AppImage
   ./KROMA-*-x86_64.AppImage
   ```

4. KROMA asks whether to install itself. Select **Install**, and find it in your
   applications menu from then on. You can delete the file you downloaded.

The keys are those of [the new Windows app](#try-the-new-windows-app). The app
downloads a new build while you use it, and starts it the next time you open
KROMA. It does not touch the app you have, and starts signed in when that one is a
canary build or 0.1.41 and later. Otherwise sign in: see
[Sign in on the TV](tv.md#sign-in-on-the-tv).

To remove it, right-click **KROMA** in the applications menu, then select
**Remove KROMA**. If something goes wrong, tell us in the
[issues](https://github.com/kromatv/kroma/issues) and attach
`~/.local/state/tv.kroma.app/log.txt`.

## Steam Deck

The Steam Deck has an app of its own, which fills the screen of the Deck and
adds itself to Steam: see [Steam Deck](steam-deck.md). It is in the canary
channel only for now. To use the desktop app of the stable version instead:

1. Switch to **Desktop Mode**.
2. Download `KROMA_VERSION_amd64.AppImage`, then make it executable: right-click
   it, select **Properties** > **Permissions**, and tick
   **Is executable**.
3. In Steam, select **Add a Non-Steam Game**, then **Browse**, and pick the
   AppImage.
4. Go back to **Game Mode** and start KROMA from your library.
5. In the controller settings for KROMA, choose the **Gamepad** layout.

| Control | Action |
| --- | --- |
| D-pad or left stick | Move |
| A | Select |
| B | Back |
| X | Play or pause |
| L1, L2 | Seek back |
| R1, R2 | Seek forward |

## Connect to your server

When KROMA opens, it looks for a server on your network. If it finds none,
enter the server's address, for example `http://192.168.1.50:4040`, then sign
in with your account.

If the server has no account yet, KROMA shows **This server is not set up
yet** and the server's address. Open that address in a web browser and create
the owner account, as in [First run](first-run.md). KROMA goes on to the
sign-in by itself once the account exists.

## Web browser

Nothing to install: open `http://SERVER_IP:4040` in Chrome, Edge, Firefox or
Safari. The server serves the web app itself. Replace `SERVER_IP` with your
server's address.
