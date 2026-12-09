## Action required

- After updating, open **Admin > Modules > Updates**: a module update that asks for more than you accepted now waits there for you.

## New

### Rate a title from its page
On the web, TVs and phones, a title's page shows **Play**, then **My list**, **Rate** and **More**. **Rate** offers **Not for me**, **Like** and **Love**, and your recommendations follow what you pick.

### A menu that folds
On the web, the menu on the left folds to its icons and stays folded on that device. The admin pages sit in the same menu, grouped by section.

## Fixed

- On Android TV and Apple TV, Back on the home screen leaves the app.
- Without a network, the phone app keeps you signed in and plays your downloads.
- On a shared phone, each account sees and deletes only its own downloads.
- In Safari on iPhone, one tap opens a title in a row.
- In dark series, the end credits no longer begin over the last scene.

## For the server owner

- This version fixes what a security audit found: each account reaches only what it may see, and a **Quick Connect** link waits for **Authorize**.
- **Places**, in **Admin > Modules**, sets which modules show in each place of the app, and in what order. The install consent lists those places.
- The server's own HTTPS uses a post-quantum key exchange with current browsers.
- Media analysis that an update interrupted starts again five minutes after the server is back.
