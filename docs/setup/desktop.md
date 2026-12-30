# Install KROMA on a computer

KROMA has an app for Macs with Apple silicon, Windows and Linux, including the
Steam Deck. It is the TV app, made for a computer: it draws its screens on the
graphics card, plays your films as they are and updates itself. You can also skip
the app: every KROMA server serves a web version at
`http://SERVER_IP:4040`.

Download the installer for your system from
[kroma.tv/download](https://kroma.tv/download) and open it: KROMA shows its own
window, and **Install KROMA** does the rest.

## macOS

The app needs a Mac with Apple silicon (M1 and later) and macOS 14 or later. To
check your Mac, open the Apple menu and select **About This Mac**. A **Chip** line
means Apple silicon. A **Processor** line means an Intel Mac.

KROMA no longer makes an app for Intel Macs. Version 0.1.39 is the last one.
If it is already on your Intel Mac, you can keep using it, but it does not
update any more. On any Intel Mac, you can use KROMA in Safari or another web
browser instead: see [Web browser](#web-browser).

1. Open `KROMA-VERSION-arm64.dmg`.
2. Drag **KROMA** into **Applications**, or open KROMA right there and select
   **Install KROMA**. If you drag it over an earlier one, quit that one first, then
   select **Replace**.

macOS asks once whether to open an app from the internet: select **Open**. The app
downloads a new version while you use it, and installs it when you quit it, without
asking again.

## Windows

You need Windows 10 or 11, 64-bit, with an Intel or AMD processor.

1. Open `KROMA-VERSION-x64-setup.exe`.
2. When Windows shows **Windows protected your PC**, select **More info**, then
   **Run anyway**. The installer is not signed by Microsoft yet.
3. Select **Install KROMA**, then **Open KROMA**.

It takes the place of an earlier KROMA. The app downloads a new version while you
use it, and installs it when you close it.

If Windows refuses with no **Run anyway** button, **Smart App Control** is on.
It blocks every unsigned app and has no exception for one app. Use the web
version in your browser instead.

### For a company

`KROMA-VERSION-x64.msi` installs KROMA for every user of a computer, with no window:

```bat
msiexec /i KROMA-VERSION-x64.msi /qn
```

An app installed this way does not update itself: install the next `.msi` over it.

## Linux

You need a 64-bit Intel or AMD processor, and a distribution as recent as Ubuntu
22.04 or Debian 12.

- On Debian and Ubuntu, install `KROMA-VERSION-x86_64.deb`, for example with
  `sudo apt install ./KROMA-*-x86_64.deb`.
- On any other distribution, use `KROMA-VERSION-x86_64.AppImage`. Make it
  executable, then open it:

  ```bash
  chmod +x KROMA-*-x86_64.AppImage
  ./KROMA-*-x86_64.AppImage
  ```

  Select **Install KROMA**, and find it in your applications menu from then on. You
  can delete the file you downloaded. **Open without installing** starts KROMA from
  that file.

KROMA plays video with mpv, which is inside the app: there is nothing else to
install. The app downloads a new version while you use it, and starts it the next
time you open KROMA.

To remove it, right-click **KROMA** in the applications menu, then select
**Remove KROMA**. If you installed the `.deb`, also run `sudo apt remove kroma`.

## Steam Deck

It is the same app as on Linux. On a Deck it fills the screen and adds itself to
Steam: see [Steam Deck](steam-deck.md).

## Use the app

| Key | Action |
| --- | --- |
| Arrow keys | Move |
| Enter | Select |
| Esc | Back |
| Space | Play or pause |
| Letters and digits | Type in the search and a PIN |
| F11, or Control + Command + F on a Mac | Full screen, and back to the window |

A mouse, a trackpad, a touch screen and a game controller work too.

## Get new versions early

The **canary** channel holds the newest build of KROMA, before its release. The app
stays on the channel you download it from. To change, install it again from the other
one: [stable](https://kroma.tv/download) or
[canary](https://kroma.tv/download?channel=canary). You stay signed in.

## Connect to your server

When KROMA opens, it looks for a server on your network. If it finds none,
enter the server's address, for example `http://192.168.1.50:4040`, then sign
in with your account.

If the server has no account yet, KROMA shows **This server is not set up
yet** and the server's address. Open that address in a web browser and create
the owner account, as in [First run](first-run.md). KROMA goes on to the
sign-in by itself once the account exists.

## If something goes wrong

KROMA keeps a log. Attach it when you
[report the problem](https://github.com/kromatv/kroma/issues).

| System | File |
| --- | --- |
| macOS | `~/Library/Application Support/tv.kroma.desktop/logs/log.txt` |
| Windows | `%LOCALAPPDATA%\tv.kroma.app\logs\log.txt` |
| Linux | `~/.local/state/tv.kroma.app/log.txt` |

## Web browser

Nothing to install: open `http://SERVER_IP:4040` in Chrome, Edge, Firefox or
Safari. The server serves the web app itself. Replace `SERVER_IP` with your
server's address.
