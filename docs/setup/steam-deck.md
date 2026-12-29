# Install KROMA on a Steam Deck

This guide puts KROMA's TV app on a Steam Deck, in your Steam library, in about
five minutes. The app is made for the Deck: it fills the screen in Game Mode,
follows the Deck's buttons and its touch screen, and updates itself.

> [!IMPORTANT]
> The app is new. It is in the **canary** channel only for now, which holds the
> newest build of KROMA. If something does not work, tell us in the
> [issues](https://github.com/kromatv/kroma/issues).

## Before you begin

- A Steam Deck, LCD or OLED, with SteamOS 3.8 or later. In Game Mode,
  **Settings** > **System** shows the version.
- A KROMA server that your Deck can reach. See [Set up KROMA](README.md).

## Download the app

1. Hold the power button of the Deck, then select **Switch to Desktop**. The
   Deck shows its desktop.
2. Open Firefox from the bar at the bottom of the screen. If the Deck does not
   have it, the same icon installs it first.
3. Open [kroma.tv/download?channel=canary](https://kroma.tv/download?channel=canary).
4. In the TV section, select **Steam Deck**, then **Download for Steam Deck**.

The file is named `KROMA-VERSION-x86_64.AppImage`. It goes in the **Downloads**
folder.

In Desktop Mode, the right trackpad moves the pointer and the right trigger
clicks. To show the keyboard, press the **Steam** button and **X** together.

## Install it

1. Open the **Downloads** folder, then open the KROMA file. The Deck asks
   whether to launch it.
2. Select **Launch**. A warning says that this will start the program.
3. Select **Continue**. KROMA asks whether to install itself and join your Steam
   library.
4. Select **Install**. Steam opens if it was closed, and a message says when
   KROMA is installed.
5. On the desktop, open **Return to Gaming Mode**.

KROMA is in your Steam library, in the **Non-Steam** tab. You can delete the
file in **Downloads**: the app has its own copy.

## Start KROMA

1. In Game Mode, open your **Library**, then the **Non-Steam** tab.
2. Select **KROMA**, then **Play**.

KROMA looks for your server. Follow
[Connect the TV to your server](tv.md#connect-the-tv-to-your-server), then
[Sign in on the TV](tv.md#sign-in-on-the-tv): the Deck signs in as a TV does,
with your phone or a code.

| Control | Action |
| --- | --- |
| D-pad or left stick | Move |
| A | Select |
| B | Back |
| X | Play or pause |
| L1, L2 | Seek back |
| R1, R2 | Seek forward |
| Touch screen | Tap or scroll |

To close KROMA, press the **Steam** button, then select **Exit game**.

## Watch on a television

Put the Deck in a dock connected to the television. KROMA follows the size of
the screen, up to 4K. The Deck's own buttons and any controller paired with it
work the same way.

## Update KROMA

There is nothing to do. When KROMA starts, it looks for a newer build and
downloads it while you use the app. The new build runs the next time you start
KROMA. Your server and your sign-in stay.

## Remove KROMA

1. Switch to the desktop as in [Download the app](#download-the-app).
2. In the applications menu, right-click **KROMA**, then select **Remove KROMA**.
3. In Steam, right-click **KROMA**, then select **Manage** >
   **Remove non-Steam game from your library**.

## Troubleshooting

### KROMA is not in the Steam library

Steam did not answer while KROMA was installing. On the desktop, open the
applications menu, right-click **KROMA**, then select **Add to Steam**.

### The buttons do nothing

KROMA has the controller layout of a keyboard. In Game Mode, select **KROMA** in
your library, open its controller settings, and choose the **Gamepad** template.

### KROMA does not find the server

The Deck and the server are on different networks, or the server uses another
port than `4040`. Type the server's address in KROMA, for example
`192.168.1.50:4040`.

### Something else goes wrong

KROMA keeps a log of its last two starts. On the desktop, right-click **KROMA**
in the applications menu, then select **Open the logs of KROMA**. Attach
`log.txt` when you [report the problem](https://github.com/kromatv/kroma/issues),
or `log.previous.txt` if you have started KROMA again since.

## Next steps

- [TVs](tv.md) for more on signing in and connecting to a server.
- [Computers](desktop.md) for the desktop app, on the other computers you have.
