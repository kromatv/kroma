## Action required

- Back up your server before updating, with **Export** in **Admin > Backup**. The update deletes plays nobody watched from the **Watch history**, and the previous version can no longer read the database.
- After updating, accept the module updates waiting in **Admin > Modules > Updates**. Until then, those modules do not start.

## New

### A home picked for each profile
On the web, TVs and phones, the home builds rows such as **For you** and **Because you watched** from what each profile watched and saved. **Trending now** is a top ten.

### Profiles for children
**Add a Kids profile**, in **Admin > Users**, makes a profile with no password for an age band. It sees only titles for that age, and leaves only through the profile picker.

### Eight more languages
Korean, German, Spanish, Japanese, Brazilian Portuguese, Vietnamese, Simplified Chinese and Arabic, laid out right to left, arrive in beta. Pick one under **Interface language**.

### A film's chapters in the player
The seek bar is cut at a film's chapters and names each one as you scrub. On the web and TVs, **Chapters**, in the player's **Settings**, lists them to jump to.

### A suggestion when a film ends
On the web and on televisions, the player no longer sits frozen when a film ends. It shows the title most like it, with its synopsis, **Play** and **Home**, and nothing starts on its own.

### Trailers in your language
On the web and on televisions, **Trailer** plays a title's trailer in the KROMA player: dubbed in your language, else subtitled, else in the original. The server needs the Trailers module.

## Fixed

- Finishing an episode no longer drops the show from **Continue watching**.
- A paused film no longer starts by itself, and plays on after a long pause.
- A remux no longer freezes now and then, and resuming mid-film no longer loads forever.
- A Blu-ray remux plays through instead of looping on the same seconds.
- A TV app plays the audio track you chose, not the file's default one.
- The Android app connects to a server at an http:// address, as on a home network.
- The next episode keeps your full subtitles, and the web player stays in fullscreen.
- Searching for a show returns the show, not each of its episodes.
- **Play on TV** from a show's page starts the episode instead of doing nothing.
- Shows grouped in one subfolder no longer merge into a single series.

## For the server owner

- Your server sends KROMA one anonymous report a day, unless you turn off **Anonymous usage statistics** in **Admin > General > Privacy**.
- **Admin > Import** brings over a Plex, Jellyfin or Emby server, with its users, what they watched, their favourites and their plays.
- Turn on **Scheduled backups** in **Admin > Backup** to save the server each night into a folder you choose, keeping the last seven.
- In **Admin > Users**, **Visible libraries** limits a member to the libraries you choose, and **Reset access** creates a link for a forgotten password.
- On a title's page, **Edit info** corrects its name, cast, studios and age rating, and changes its pictures.
- At home, apps reach the server at its local address, unencrypted. **Direct connection at home**, in **Admin > Network**, turns it off.
- If an external qBittorrent or Transmission saves outside your libraries, add its folder to **Download folders** in **Admin > Acquisition**.
- Setup guides are at kroma.tv/docs. A 64-bit ARM Synology on DSM 7.2 or later now has its own package, and `npx @kromatv/installer` sets up a Samsung TV.
