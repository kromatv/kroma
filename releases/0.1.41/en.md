## Action required

- On an Android phone, the 0.1.40 app closes as soon as it opens. Update it from Google Play, or install the 0.1.41 file over it. The Android TV app is not affected.

## New

### A film starts fast, even far from home
On the web, far from your server, a film gets ready as soon as you open its page. In tests, the picture came less than 2.5 seconds after **Play**, where it took 6.

### Pick a Kromie as your picture
**Choose an avatar** offers 72 portraits of the Kromies, KROMA's mascots. A new account wears one from the start, and you can still use a photo of your own.

### On a TV, everything reads from the sofa
Text is larger on every screen and in the player. Back returns to the poster you had just opened, not to the top of the page.

### Shortcuts on the app's icon
On iPhone, press and hold the KROMA icon to resume your last title, or to open **Search**, **My list** or **Downloads**.

### Delete your own account
On the web and in the mobile app, **Delete my account**, at the end of your profile, erases your profile, your list, your watch history and your devices. It can't be undone.

## Fixed

- On Android phones, the app opens again. Version 0.1.40 closed at once.
- On a Google Cast TV, a film with subtitles no longer stays on a black screen.
- A TV no longer signs your profile out when the server restarts.
- On the web, a click on the seek bar no longer pauses the film.
- With a mouse, **Play now** starts the next episode on the first click.
- In the mobile app, a downloaded film resumes where you left it.
- The mobile app keeps the audio track and subtitles you picked, even after you close it.
- With no network, the mobile app leads to your downloads instead of showing an error.
- On the web, the next film keeps the volume of the one before.
- In the mobile app, switching between light and dark changes the whole screen at once.

## For the server owner

- In **Admin > Storage**, **Clear now** no longer deletes profile pictures or the artwork you chose. The page also opens without a wait.
- **Spare model**, in **Admin > AI**, takes over when your model does not answer. A free OpenRouter model gets one by itself.
- With **KROMA+**, apps go straight to your server when your router allows it, with no HTTPS setting and no restart. Otherwise the relay takes over.
- A module sees the first library added to a new server, without a restart.
- A recycle bin inside a library's folder is refused, and a refused setting now says why.
- In **Admin > Library**, a followed film with no file no longer shows as **Complete**.
