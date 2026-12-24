# Shortcuts on the app's icon, iOS and Android

What iOS and Android do with the lines a long press on an app's icon shows, as
`clients/mobile` sets them in `modules/icon-shortcuts`. Each fact names its
source and how it is known. Read 2026-12-24.

## iPhone and iPad

Sources: [Add Home Screen quick actions](https://developer.apple.com/documentation/uikit/add-home-screen-quick-actions),
the Human Interface Guidelines on
[Home Screen quick actions](https://developer.apple.com/design/human-interface-guidelines/home-screen-quick-actions),
and Expo's `ios/Expo/ExpoAppSceneDelegate.swift` (expo 58.1.4). Documented, and
read from source.

- An app sets `UIApplication.shared.shortcutItems` at any point. "You can
  provide a total of four", and the system shows as many as fit beside its own
  lines (Edit Home Screen, Remove App).
- A title says what the action does and stays short, a subtitle gives context,
  and neither names the app. The icon is an SF Symbol.
- A press that launches the app arrives in the scene's `connectionOptions`, and
  one on a running app in `windowScene(_:performActionFor:completionHandler:)`.
  Expo's scene delegate forwards both to the app delegate subscribers'
  `application(_:performActionFor:completionHandler:)`. At launch that is before
  any JavaScript runs, so the module keeps the press until it is asked for.

## Android

Sources: [Create shortcuts](https://developer.android.com/develop/ui/views/launch/shortcuts/creating-shortcuts)
and [Best practices for shortcuts](https://developer.android.com/develop/ui/views/launch/shortcuts/best-practices).
Documented. Not yet seen on a device.

- "We recommend that you publish only four distinct shortcuts", though the API
  takes up to 15.
- A shortcut shows one line of text: the long label where there is room for it
  (25 characters advised), else the short one (10 advised). KROMA's long label
  is the title and the subtitle, its short one the subtitle.
- "Shortcut icons can't include tints", so each glyph carries its colour. An
  adaptive icon is cut by the launcher to its own shape.
- A shortcut "can launch an unexported activity within the publisher app"
  ([`ShortcutInfo.Builder.setIntent`](https://developer.android.com/reference/android/content/pm/ShortcutInfo.Builder)).
  Its intent needs an action.
- Android keeps the intent that first launched an activity and starts the
  activity from it again after it ended the process. A press sent straight to the
  main activity would be answered again days later, by a tap on the icon alone.
  A shortcut opens `ShortcutPressActivity` instead, the "trampoline activity" of
  [Manage shortcuts](https://developer.android.com/develop/ui/views/launch/shortcuts/managing-shortcuts):
  it keeps the press, opens the app as its icon does and ends.
- "Dynamic shortcuts aren't preserved when the user restores their data onto a
  new device": the app sets them again each time it opens.
