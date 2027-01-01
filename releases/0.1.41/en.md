## Action required

- On an Android phone, the 0.1.40 app closes as soon as it opens. Update it from Google Play, or install the 0.1.41 file over it. The Android TV app is not affected.
- On a Samsung or LG TV, the 0.1.40 app may not open, depending on the country the TV is set to. On the computer that installed it, run `npx @kromatv/installer update`.

## New

### KROMA opens and plays much faster
The mobile app and the web show your home without waiting for the server, and pages open faster on TVs. On the web, far from your server, a film starts in under 2.5 seconds in tests, where it took 6.

### Your next episodes, already on the phone
**Automatic downloads**, in the mobile app's settings, takes your next episodes over Wi-Fi while the app is open. On iPhone, the lock screen and the Dynamic Island show the time left.

### Send a film with a link
On the web and in the mobile app, **More > Share** sends a link that opens the title in someone's KROMA app, if they have an account on your server. Invitations open there too.

### After a film, the rest of its saga
A film's page now offers the rest of its saga first, then films with the same themes and genres. When a film ends, KROMA offers the next part, if you haven't seen it.

### A Kromie as your picture, and as the app's icon
**Choose an avatar** offers 72 portraits of the Kromies, KROMA's mascots. On mobile, Apple TV and Android TV, **App icon**, in the settings, changes KROMA's icon too.

### On a TV, everything reads from the sofa
Text is larger on every screen and in the player. Back returns to the poster you had just opened, not to the top of the page.

## Fixed

- On Android, the app no longer closes at launch, or while a sound fades out.
- On Windows, Linux and the Steam Deck, the app no longer plays films without their picture.
- On Samsung and LG TVs, the app opens whatever country the TV is set to.
- On Apple TV, OK works in the search: a letter is typed, a title opens.
- A film you left no longer starts over, even one downloaded to your phone.
- On a Google Cast TV, a film with subtitles plays, and keeps its place when the phone sleeps.
- A TV no longer signs your profile out when the server restarts.
- The mobile app keeps the audio track and subtitles you picked, even after you close it.
- With no network, the mobile app leads to your downloads instead of showing an error.
- On TVs, a film with DTS sound (Samsung, LG) plays, and an HDR one (Android TV) is no longer black.

## For the server owner

- In **Admin > Storage**, **Clear now** no longer deletes profile pictures or the artwork you chose. The page also opens without a wait.
- **Admin > Features** lets you try what is not finished yet, such as the new home and the new film pages, for a few people or for everyone.
- **Admin > Home page** hides the rows of the home you do not want and puts the others in order, for every account and on every device.
- A library can have its own language. **Language of titles**, in **Admin > Sources**, sets the one its names, summaries and posters show in.
- From the next update on, a version that does not start on Synology or in Docker gives its place back to the one before, with your data.
- The server answers as soon as it starts, without waiting for its modules. In Docker, it can now convert films on an AMD graphics chip too.
- **Admin > Modules** reads like an app store, with pictures and what changed in each module. You can also go back to an earlier version.
- On the web, **Edit artwork** offers TMDB's posters, backdrops and logos. KROMA also reads a series' banners and its season names from Kodi.
