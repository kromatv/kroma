## Action required

- After updating, open **Admin > Modules > Updates**: a module update that asks for more than you accepted now waits there for you.
- The Mac app now needs a Mac with Apple silicon (M1 and later). On an Intel Mac, keep the app you have, which no longer updates, or open KROMA in a web browser.

## New

### The whole console in the app
If you manage the server, the phone and tablet app now holds every page of the console under **Account > Server**, module pages included. On a tablet, its menu stays beside the page.

### Rate a title from its page
On the web, TVs and phones, a title's page shows **Play**, then **My list**, **Rate** and **More**. **Rate** offers **Not for me**, **Like** and **Love**, and your recommendations follow what you pick.

### Every season has its own name and summary
On the web, TVs and phones, a season shows its own name and summary above its episodes, taken from its season.nfo file or from TMDB.

### Title pages open on their artwork
In the phone and tablet app, a title's page opens on a large image that fades into the page, under the title's logo where it has one. The **Movies** and **Series** pages and the top of the home do the same.

### A menu that folds
On the web, the menu on the left folds to its icons and stays folded on that device. The admin pages sit in the same menu, grouped by section.

### A sidebar on tablets
On a tablet, the app swaps its tab bar for a sidebar on the left, and the pages spread across the wider screen.

## Fixed

- On Android TV and Apple TV, Back on the home screen leaves the app.
- Without a network, the phone app keeps you signed in and plays your downloads.
- On a shared phone, each account sees and deletes only its own downloads.
- In Safari on iPhone, one tap opens a title in a row.
- In dark series, the end credits no longer begin over the last scene.
- After a while away, the home opens without waiting for the server to rebuild it.
- The first visit to a page of posters no longer slows down the rest of the server.

## For the server owner

- This version fixes what a security audit found: each account reaches only what it may see, and a **Quick Connect** link waits for **Authorize**.
- A film or an episode with no picture in its folder takes the one stored in its MKV or MP4 file. A picture you chose by hand still comes first.
- **Edit info** also sets a title's runtime, countries and original language, and **Edit season info** a season's name and summary.
- **Places**, in **Admin > Modules**, sets which modules show in each place of the app, and in what order. The install consent lists those places.
- The console spells out what it showed as codes: **Every 15 minutes** for a task, and countries and languages by name.
- The server's own HTTPS uses a post-quantum key exchange with current browsers.
- Media analysis that an update interrupted starts again five minutes after the server is back.
