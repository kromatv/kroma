# Troubleshooting

Problems people meet when they set up KROMA, with their cause and the fix. Each
heading is what you see. Start by reading the server log: it usually names the
problem.

## Read the server log

- **In KROMA**: **Server** > **Logs**.
- **Docker**: `docker compose logs kroma`, in the folder of the compose file.
  Add `-f` to follow it live.
- **Synology package**: `/var/packages/kroma/var/kroma.log`, over SSH.
- **Container Manager, QNAP, Unraid, TrueNAS**: the log of the `kroma`
  container, in the app manager.

For more detail, set `RUST_LOG=debug` and restart KROMA. Remove it afterwards:
the debug log grows fast.

## Find the server's address

The server's address on your network is a number such as `192.168.1.50`.

- **On a NAS**: the address you use to open its admin page.
- **On Linux**: run `hostname -I`. The first number is usually the one.
- **On a Mac**: **System Settings** > **Wi-Fi** or **Network** > **Details**.
- **In your router**: the list of connected devices shows every address.

KROMA is at that address on port `4040`: `http://192.168.1.50:4040`.

## The web page does not open

1. Check that the server runs:
   - Docker: `docker compose ps` shows `kroma` as `running`.
   - Synology package: **Package Center** shows KROMA as **Running**.
2. Check the address. It starts with `http://`, not `https://`, and ends with
   `:4040`.
3. Open `http://SERVER_IP:4040/api/health` in the browser. If it answers with
   `"status":"ok"`, the server works and the problem is in the browser: clear
   its cache, or try another one.
4. Check the firewall of the machine that runs KROMA. It must allow TCP port
   `4040`:
   - Synology: **Control Panel** > **Security** > **Firewall** > **Edit Rules**.
   - Linux with ufw: `sudo ufw allow 4040/tcp`.

## `Create the owner account from the server's local network`

You opened KROMA through an address from outside your network, such as a
tunnel or a domain name, or through a reverse proxy. The first account can only
be created at the server's own address, from home. Open KROMA with its local
address, such as `http://192.168.1.50:4040`, from a device on the same network.
On the computer that runs KROMA, `http://localhost:4040` works too.

## A library stays empty after a scan

KROMA cannot see or read the folder, or does not recognize the files in it.

1. Read the log after a scan. Two warnings point at this problem:
   `entries skipped`, followed by the folder and one file KROMA could not open,
   and `configured libraries produced no items`.
2. Check that the folder exists where KROMA looks:
   - Docker: the library folder must be the path inside the container, such as
     `/media/Films`. List it from inside:

     ```bash
     docker compose exec kroma ls /media
     ```

     An empty answer means the folder is not mounted. Check the `volumes:` lines
     of the compose file.
   - Synology package: the path starts with `/volume1/`, or the number of your
     volume.
3. Give KROMA read access to the folder:
   - Synology package: [give the `kroma` user access](synology.md#give-kroma-access-to-your-media),
     then restart KROMA.
   - Docker: the user in `user:` must be able to read the folder. See
     [Docker](docker.md#mount-your-media-folders).
4. Check the names of the files. See
   [Name your files](media-folders.md#name-your-files).
5. Under **Server** > **Sources**, select **Scan** on the library.

## A film you deleted is still listed

KROMA takes a title out of the listing only after a scan that read every folder
of its library. It keeps the title out of sight, with its watch history and
resume points, and lists it again when the file comes back. While one folder is
missing, empty, or holds a link KROMA cannot open, the scan keeps every title of
that library listed. A share that is not mounted yet loses nothing that way.

1. Open **Server** > **Tasks** and read the last run of **Library scan**. Each
   folder KROMA could not read has a line that names the library and the
   folder, and ends with `kept every title it holds`.
2. Mount that folder again, or remove the link whose file is gone. A folder that
   is empty on purpose holds the library back too: remove it from the library
   under **Server** > **Sources**.
3. Under **Server** > **Sources**, select **Scan** on the library.

## A film shows the wrong title or poster

KROMA picked the wrong match from the file name. Signed in as the owner, open
the film, choose **Manage** > **Fix the match**, search for the right title,
then select **Use this title**.
To avoid it, name the folder with the title and the year:
`Blade Runner 2049 (2017)`.

A poster can also come from a picture in the film's folder or inside its video
file, which comes before the one from the internet. To show another one, choose
**Manage** > **Edit artwork**, then press one of those TMDB has or upload yours.

A home video or a film TMDB does not know has no match to fix. Open it, choose
**Manage** > **Edit info**, and write its title, release date, runtime,
original language, countries, summary, genres, tags, directors, studios, age
rating, cast and crew. When
**Fix the match** finds nothing, its **Edit info** button opens the same form. For the
release date, write the year alone, as `1995`, or the day, as `1995-12-15`. A
sort title files the title under another name, such as
`Lord of the Rings, The`, and leaves the title shown as it is. An original
title, such as `Das Boot`, shows under the title when the two differ, and a
tagline shows above the summary. Write the age rating as `12`, `PG-13` or
`FR-12`: profiles with an age limit go by it. A series' studio is the
network that airs it, such as `HBO`. Write the runtime in minutes: a series'
runtime is the length of one episode. Pick the original language from the list
as you type. Tags are words of your own the title is filed under, such as
`Christmas`. Genres, tags, countries, directors, studios and cast are
lists of names: type, then pick a suggestion, or choose **Add** to keep a name
nothing suggests. Genres and tags are suggested from your library, countries
from every country, people and studios from TMDB, with their photo or logo. Under **Cast**, each row holds an actor
and the part they play, in credit order. Under **Crew**, each row holds a
person and their job: pick one, such as **Writer**, **Producer** or
**Composer**, or write another. An actor, a director or a person of the crew
TMDB did not give for the title gets the photo and the page TMDB has under that
exact name, a few moments later. What you
write there shows in every language and stays through a rescan. **Reset**,
beside a field you changed, gives it back to the `.nfo` or TMDB when you save.
**Movies** and **Series** sort and filter by what you
write, and a year you write replaces TMDB's release date when the two differ.
To write an episode's name, air date or summary, open its series and choose
**Edit info** in the menu at the end of the episode's row.
To give a season a name of its own, such as `Book One: Water`, or a summary,
open its series and choose **Manage** > **Edit season info**, then the season.

## A TV or app does not find the server

The apps search your home network for a server on port `4040`. The search
fails when:

- the device is on another network than the server, such as a guest Wi-Fi, a
  separate network for TVs, or mobile data;
- your Wi-Fi isolates devices from each other, an option some routers call
  **AP isolation** or **client isolation**;
- KROMA uses another port than `4040`.

In each case, type the address in the app: `http://SERVER_IP:4040`. If even that
fails, open the same address in a browser on that network to check that the
server can be reached from there. To reach KROMA from outside your home, see
[HTTPS, reverse proxies and remote access](network.md).

## KROMA works on mobile data, but not on one Wi-Fi

Many offices, schools and hotels filter the internet. Their firewall often
blocks an address it has never seen, and the address of your server is one that
few people visit. The app then says that the server is out of reach, and a
browser on that Wi-Fi shows a page from the firewall or warns about the
certificate. Do not go past that warning: what answers is the firewall, not your
server.

1. Turn off Wi-Fi on your phone and open KROMA on mobile data. If it works, the
   Wi-Fi blocks the address.
2. Keep using mobile data, or share it with your computer or tablet.
3. If you use that network every day, ask the people who run it to allow your
   server's address. With KROMA+, it ends with `kroma.direct`. If you attached a
   domain of your own, give them both.

A film you [downloaded to your phone](mobile.md#have-something-to-watch-before-a-flight)
plays on any network.

## A film does not play, or stops to load

A screen that cannot play a file asks the server to convert it. Without a
graphics chip, a 4K conversion can be too slow for the server.

1. Read the log while the film starts. It says whether the server converts
   the video, and on what.
2. Set up [hardware transcoding](hardware-transcoding.md) if the server has a
   graphics chip.
3. Try the film on another device. If it plays there, the first device needs a
   conversion that the server cannot keep up with.

If the player says the server is busy, too many conversions run at once. See
`KROMA_MAX_TRANSCODES` in the [configuration reference](configuration.md#transcoding).

## The app closes, or says that something went wrong

The app can send your server what went wrong. It stays off until you turn it on:

- On a phone or a tablet: **Settings**, then **Send crash reports to your
  server**.
- On a TV: **Settings**, **Device**, then the same line.

Do again what made the app fail. The error is then in the server log, on a line
that contains `a client crashed`. A report holds the error, the version of the
app and the model of the device. It goes to your server and nowhere else.

## Report a problem

If this page does not solve it,
[open an issue](https://github.com/kromatv/kroma/issues) with:

- the KROMA version: in the web app, select the version number at the bottom
  of the menu, which copies it;
- how you installed the server: Docker, Synology package, or another NAS;
- the device and model, for a playback problem;
- what you did, what you expected, and what happened instead;
- the lines of the server log from that moment.

The log can hold addresses of your network. Remove what you do not want to
share before you post it.
