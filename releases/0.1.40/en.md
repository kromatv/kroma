## Action required

- After updating, open **Admin > Modules > Updates**: a module update that asks for more than you accepted now waits there for you.
- The Mac app now needs a Mac with Apple silicon (M1 and later). On an Intel Mac, keep the app you have, which no longer updates, or open KROMA in a web browser.

## New

### Watch a film or a series together
On the web, **Watch together**, on a title's page, brings up to eight accounts of your server into one session. When one person pauses, it pauses for everyone, and anyone can react or write a message.

### Rate a title from its page
On the web, TVs and the mobile app, a title's page has a **Rate** button: **Not for me**, **Like** or **Love**. Your recommendations follow what you pick.

### Your library, even offline
With no network, the mobile app lets you browse and search your movies and series, switch profiles and play your downloads. It no longer signs you out.

### Every season has its own name and summary
On the web, TVs and the mobile app, a season shows its own name and summary above its episodes, taken from its season.nfo file or from TMDB.

### A new look for the mobile app
A title's page opens on a large image. On a tablet, a sidebar replaces the tab bar. On iPhone, press and hold a poster for **Play**, **My list** or **Mark as watched**.

### Downloads that take less space
In the mobile app's settings, **Only my audio language** leaves the other dubs out of your downloads. On the **Downloads** page, the trash button deletes the ones you have watched, all at once.

## Fixed

- Samsung TVs from 2017 to 2019 and LG TVs from 2018 and 2019 no longer show a black screen.
- On iPhone and iPad, an app update no longer deletes your downloads.
- On an LG TV, an MP4 film you resume keeps the right position.
- **Skip Intro** skips the title sequence, not the recap of the previous episode.
- In dark series, the end credits no longer begin over the last scene.
- On Android TV and Apple TV, Back on the home screen leaves the app.
- In Safari on iPhone, one tap opens a title in a row.
- A Kids profile no longer gets a notification for a film it cannot see.
- A film named in Cyrillic, Greek, Japanese or Korean now finds its poster.
- The home, **Movies** and **Series** open without waiting for the server to build them.

## For the server owner

- The mobile app now holds the whole admin area, under **Account > Server**, module pages included.
- This version fixes what a security audit found: each account reaches only what it may see, and a **Quick Connect** link waits for **Authorize**.
- Approve or deny a request right in your notifications, on the web and in the mobile app.
- **Edit info** also sets a title's runtime, countries, original language and tags, and **Edit season info** a season's name and summary.
- A film or an episode with no picture in its folder takes the one stored in its MKV or MP4 file. A picture you chose by hand still comes first.
- **Places**, in **Admin > Modules**, sets which modules show in each place of the app, and in what order.
- Converting a film's audio for a browser takes half the processor time it did, and background analysis waits while someone browses KROMA.
- After the update, the server analyses every season again to place intros and credits better. It pauses while something plays.
