# Install KROMA on a phone or tablet

KROMA for iPhone, iPad and Android is a beta. iPhone and iPad install it with
TestFlight, Apple's app for testing apps. Android installs it from Google Play.

## iPhone and iPad

You need iOS or iPadOS 16.4 or later.

1. Install [TestFlight](https://apps.apple.com/app/testflight/id899247664) from
   the App Store.
2. Open this link on the iPhone or iPad:
   [testflight.apple.com/join/ZjgQdunW](https://testflight.apple.com/join/ZjgQdunW).
3. Select **Accept**, then **Install**.

KROMA appears on the home screen. TestFlight tells you when a new version is
ready. A beta version stops working 90 days after it was published, so keep it
updated.

The same beta gives you KROMA on your Apple TV. See [Apple TV](apple-tv.md).

### Beta or canary

KROMA has two TestFlight links, and you choose one:

- **Beta**, the link above. A new version comes at most once a night, after a
  day in which the app changed.
- **Canary**:
  [testflight.apple.com/join/wxUevnw1](https://testflight.apple.com/join/wxUevnw1).
  A new version comes after each change to the app. It has had less testing,
  and Apple reviews each one first, so it can arrive a few hours after the
  change.

If you join both, TestFlight offers the newest version of either.

## Android phone and tablet

You need Android 7 or later. Google Play installs KROMA, then each new version
by itself.

1. Open KROMA on Google Play:
   [play.google.com/store/apps/details?id=tv.kroma.app](https://play.google.com/store/apps/details?id=tv.kroma.app).
2. Select **Install**.

If Google Play does not find KROMA, it is not public there yet. Become a tester
first:

1. Join the tester group with your Google account:
   [groups.google.com/g/kroma-android-beta](https://groups.google.com/g/kroma-android-beta).
   Until you join, the page says that you have no access.
2. Open the test page and select **Become a tester**:
   [play.google.com/apps/testing/tv.kroma.app](https://play.google.com/apps/testing/tv.kroma.app).
   It can take a few hours to work after you join the group.
3. Open KROMA on Google Play again.

### Without Google Play

The file of each version, `KROMA-mobile-VERSION.apk`, is attached to its
[release on GitHub](https://github.com/kromatv/kroma/releases/latest).

1. On the phone, download the file, then open it.
2. If Android asks, allow your browser to install apps, then go back and
   select **Install**.

You install each update yourself, over the version you have.

To move from the file to Google Play, uninstall KROMA first, because one cannot
replace the other. This also deletes the films downloaded on the phone.

## Connect to your server

1. Open KROMA. On your home network, it lists the servers it finds. If yours is
   not there, select **Add a server** and enter its address, for example
   `http://192.168.1.50:4040`.
2. Sign in with your account.

To take a server out of the list, select **Edit** beside **Your servers**, then
the server, and confirm with **Remove**. A swipe or a long press on the server
offers it too. Its profiles are signed out of your phone, and nothing is deleted
on the server. To see the list from the profiles, select **Add**.

To take one profile off your phone, hold it on the **Who's watching?** screen,
select **Remove**, and confirm. Nothing is deleted on the server. To bring it
back, select **Add**, then its server.

If the owner sent you an invitation link and you have no account yet, make it in
the app:

1. Open the link on your phone. KROMA opens and shows the address of the server.
   If your browser opens instead, select **Open in the app**.
2. If you know this server, select **Continue**.
3. Enter your email, a name and a password, or select a provider such as Google
   if the server offers one.
4. Choose your picture, then select **Continue**.

You can also copy the link, select **I have an invitation** in the app's list of
servers, and paste it there.

Away from home, the app reaches the server only if the server is reachable from
the internet. See [HTTPS, reverse proxies and remote access](network.md). If it
works on mobile data but not on one Wi-Fi, that network
[blocks the address](troubleshooting.md#kroma-works-on-mobile-data-but-not-on-one-wi-fi).

## Send a film or a show to someone

1. Open the film or the show, then select **More** > **Share**.
2. Pick how to send the link, for example by message or by email.

On a phone with KROMA, the link opens the title in the app. The first time,
KROMA shows the server's address and waits for you to select **Continue**. On a
computer, the link opens a page that leads to the server. The person needs an
account on your server.

The server's web page has the same **Share** in its menu. On a computer, it
copies the link.

The link works away from home only if the server is reachable from the internet
and knows its public address. See
[HTTPS, reverse proxies and remote access](network.md).

## Change the language

KROMA starts in your phone's language. To pick another one, in KROMA, open
**Account** > **Settings** > **Interface language**. Your other devices
follow the choice for your profile.

You can also pick it in the phone's own settings:

- **iPhone and iPad:** open **Settings** > **KROMA** > **Language**. iOS
  restarts KROMA in that language. A language picked in KROMA does not change
  this setting: if the two differ, KROMA shows it under **Interface language**,
  with **Open settings** to change it there too. If **Language** is missing,
  add a second language in **Settings** > **General** > **Language & Region**:
  iOS shows the row only to people who use more than one.
- **Android 13 or later:** open **Settings** > **Apps** > **KROMA** >
  **Language**. A language picked in KROMA shows there too.

## Choose 12-hour or 24-hour time

KROMA writes times as your phone does, such as `8:15 PM` or `20:15`. To choose
yourself, open **Account** > **Settings** > **Time format**. The choice belongs
to your account: the web app and your TVs follow it.

**Automatic** goes back to the phone's own setting. On a computer or a TV, it
follows the language and the region of the device.

You can make the same choice on the web, in your account settings, and on a TV,
in **Settings**.

## Choose the app's icon

KROMA comes with 21 icons. To choose the one on your Home Screen, open
**Account** > **Settings** > **App icon** and tap the one you like. The icon
changes at once, on this device only.

On an iPhone or an iPad, a message says that the icon changed. On some Android
phones, the icon moves to another place: drag it back where you want it.

An Apple TV and an Android TV have the same choice, in **Settings** >
**App icon**. Some Android TVs show the new icon on their Home Screen only after
a restart.

## Have something to watch before a flight

A download started at the gate depends on the airport's network. KROMA can fill
the phone while you are at home instead: the next episodes of the shows you are
watching, then your list.

1. Open **Account** > **Settings**, or **Account** > **Downloads**.
2. Under **Automatic downloads**, choose how much room KROMA may use on the
   phone.

KROMA downloads these titles on Wi-Fi only, while the app is open and nothing
plays. It deletes each one after you watch it, and takes the next. A title you
download yourself always goes first, and KROMA never deletes it.

If you delete one of these titles, KROMA does not download it again by itself.

A press on **Download** takes the version of a title that reaches the phone
first. On the server's own network that is the original. Away from it, a server
with **Light downloads** turned on makes a smaller version while it sends it. To
choose each time, turn on **Ask which version to download** in **Account** >
**Settings**.

At the gate, open **Account** > **Downloads**: it shows the time left for each
title and for all of them. Stay on that page until they are done. The screen
stays on, and the titles arrive faster than when the phone is locked or shows
another app. If you do leave, they go on from where they were.

The backup of an iPhone or iPad does not hold your downloads, so that films do
not fill your iCloud storage. After you move to a new device, download them
again.

## Delete downloads in the iPhone's settings

When the iPhone or iPad is full, you can delete films without opening KROMA:

1. Open **Settings** > **General** > **iPhone Storage** > **KROMA**. Under
   **Documents**, iOS lists each film and episode you downloaded, with its size.
2. Select **Edit**, then delete the ones you no longer want.

They are gone from **Downloads** the next time you open KROMA. Films and episodes
downloaded with an earlier version appear there after you open KROMA once.

The same files are in Apple's **Files** app, under **On My iPhone** > **KROMA**.
Each one is a `.kmov` file, which holds the film with its subtitles and pictures,
and Files shows it with its poster. Open one there and KROMA plays it. Anyone who
can unlock the phone sees the files, whichever KROMA profile downloaded them.

## Open the pages your server's modules add

A module on your server can add a page for every account, such as **Lights**.
On a phone, open **Account**: these pages are listed in their own group, under
**Settings**. On a tablet, the sidebar lists them after **My list**. You see
only the pages your account has the rights for. A Kids profile sees them too.

## Delete your account

You can delete your own account from the app or from your server's web page.
Your profile, your list, your watch history and your devices are erased from
that server, and nobody can bring them back. The films and shows stay.

1. Open **Account** and tap your name or your picture. In a web browser, open
   your account settings, on the **Security** tab.
2. At the bottom of the page, select **Delete my account**.
3. Type your password, then select **Delete my account** again. The app also
   removes what your account downloaded to the phone, and signs you out.

If you signed up through another service and have no password, KROMA asks only
for the confirmation.

If you are the only person who can run the server, KROMA asks you to give
someone else the right to manage accounts and settings first, in **Server** >
**Users**. To remove a server that only you use, uninstall it and delete its
data folder instead.

If you cannot sign in any more, ask the person who runs your server: they can
delete your account in **Server** > **Users**. KROMA has no copy of your
account, because your account exists only on that server.

## Watch over your server

If your account can manage the server, open **Account** > **Server**. It lists
every page of the server console your account may open, grouped as on the web.

- **Dashboard** shows who is watching and on which device, what the server is
  transcoding, its processor, memory and network use, and what was watched
  lately.
- **Watch history** lists every play, filtered by library, member or period.
  Tap a row to open the title.
- **Reports** lists the problems members reported on a title. Tap one to read
  it, open the title, or mark it resolved or dismissed.
- **Users** lists the members, the people asking to join and the invitations
  nobody has used yet. Tap a member to change their name, rights and libraries
  or delete the account. **Invite a user** makes a link and opens your phone's
  share sheet to send it.
- **Updates** shows the version the server runs and the newest one on its
  channel. Install it, follow each step while it installs, switch between
  Stable and Canary, or restart a server that can start itself again.
- **Tasks** lists the server's background jobs with their schedule and how far
  a running one has come. Start or stop a job, turn its schedule on or off,
  change when it runs, or open its last runs and their log.
- **General** and **Transcoding** hold the server's settings, as on the web:
  its name, preferences and appearance, then hardware acceleration and
  conversion quality. The server saves a setting as soon as you change it.
- **Logs** shows the server's latest lines, filtered by level, source or text.
  Leave **Follow** on to keep the newest line in view.
- **Storage** shows how full each of the server's disks is and what its caches
  hold. Change how big the image and transcoding caches may grow, empty the
  cache, or reset the metadata of every title.
- **Libraries** shows each library with its folders, size and last scan. Scan
  one now, add another, or change a library's name, kind, folders and automatic
  scan, choosing each folder from the server's own disks.
- **Notifications** writes a notification and sends it to you, to the
  administrators or to everyone, with a picture from the server or from your
  phone's photos, and lists the latest pushes with why any did not arrive.
- **Backup** turns the server's own backups on or off, chooses the folder on
  the server they go to and how many it keeps, and says how the last one went.
  **Export** saves the server's settings and accounts to a folder you choose on
  your phone, encrypted with a password if you want; **Import** restores them
  from a backup file on your phone.
- **Pipeline** lists every title the server prepares and where each one is in
  its treatments, starting with those that need attention. Narrow it by state
  or kind, search it, tap a title to run one treatment again or reprocess it,
  or pause every treatment at once.
- **AI** turns on the language model behind the personalized home sections and
  taste profiles, and holds the providers it can use: add one, choose its kind,
  address, key and model, test it, and pick the default. Tap **Load models** to
  choose from the models the provider offers. **Spare model** is the one KROMA
  asks when the model does not answer. Nothing changes until you tap **Save**.
- **Performance** shows where the server spends its time over the last hour,
  day, week or month: per request, job, database statement and function, and
  its slowest requests. Tap a row for its detail, export the measures to a
  file, or turn measuring on or off.
- **Library** lists every title on the server, whether the server follows it
  and what it is missing. Narrow it by view, kind or name, follow or stop
  following one title or several at once, or add titles from your libraries or
  from TMDB. Tap a title to see its seasons and episodes and choose which ones
  the server follows. **Upcoming** lists what airs next, and **Requests** lists
  what members asked for. Tap a request to approve, deny or delete it.
- **Sign-in** lists the ways people sign in to the server, in the order the
  sign-in screen shows them. Turn the password or a provider on or off, move
  them up or down, and add, set up or remove a provider. **Test sign-in** opens
  the provider in your phone's sign-in window and shows what it said about you;
  a provider appears on the sign-in screen once a test passes. **Preview**
  shows the phone's sign-in screen as people will see it. Nothing changes
  until you tap **Save**, and leaving with changes not saved asks first.
- **Network** shows the connections the server and its modules make, where
  they go, the devices that connect to it and what it listens on. Narrow the
  connections by caller, purpose, host or verdict, or pause them to read. On a
  phone or a tablet each connection is a row that reads where it went, who made
  it and why, what it did and when.
  **Rules** decide, top to bottom, which connections go direct, through the
  VPN or are blocked: add, change or reorder them and tap **Save**; leaving
  with changes not saved asks first. **Middleware** orders the modules that
  can block or reroute a connection, and **Settings** holds the server's
  network settings.
- **Import** brings your libraries, your people and what everyone watched over
  from another media server. Choose the server you use today, accept what its
  import module may do if this server does not have it yet, and sign in, with
  its form or on its own page in the in-app browser. Uncheck what you leave
  out, check where each folder is on this server and tap **Start the import**;
  it goes on in the background. Under it are the sign-ins earlier imports
  keep: tap **Forget** on one you no longer use.
- **Modules** opens on **Discover**, the store: the modules the server's
  registries offer, on one shelf per category, each with a button to install or
  update it. **Installed** lists what the server runs, with a switch to turn a
  module on or off and the updates waiting above. **Places** hides or reorders
  the modules in each place they fill in the apps. **Features** says what the
  modules let KROMA do, such as trailers or subtitles, and which one to install
  for what is missing. **Registries** adds or removes the catalogs modules come
  from, by the address of a Git repository or of a registry. The button at the
  top imports a **.kmod** file from your phone and shows what is in it before it
  installs. Tap a module to open its page: what it does, who made it, its
  license and its source code, what it may do, the modules it works with and its
  versions, to [go back to an earlier one](updates.md#go-back-to-an-earlier-version-of-a-module).
  **Manage**, on the page of an installed one, holds its state, its settings,
  with the panels the module draws itself, its connections and its latest log
  lines, with buttons to update, restart or uninstall it.
  If the app could not load a module's screens, its settings say why.

Pull down on any of these pages to refresh it, except General, Transcoding,
AI and Sign-in, which read the server's settings when you open them, Import,
which asks the server at each step, and Logs, which refreshes on its own every
few seconds.

A page a module adds opens in the app too: find it in the list under its
group, or under **Module pages**. A link on a module's page to a page the app
does not have opens that page of the server in the browser.

## Next steps

- Sign in a TV from your phone: [TVs](tv.md#sign-in-on-the-tv).
- [Troubleshooting](troubleshooting.md#a-tv-or-app-does-not-find-the-server).
