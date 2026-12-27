# iOS: Live Activities

What the iPhone app relies on to keep its downloads and the remote of a TV in the
Dynamic Island and on the Lock Screen. The code is
`packages/widgets/ios/Activity*.swift`,
`packages/widgets/ios-extension/Sources/KromaActivitiesUI/` and, for the remote's
buttons, `clients/mobile/modules/tv-remote/`. Read 2026-12-27.

## Sources

- **AK**: Apple, "Displaying live data with Live Activities",
  <https://developer.apple.com/documentation/activitykit/displaying-live-data-with-live-activities>.
- **PV**: Apple, `ProgressView.init(timerInterval:countsDown:)`,
  <https://developer.apple.com/documentation/swiftui/progressview/init(timerinterval:countsdown:)>.
- **DD**: Apple, "Displaying dynamic dates",
  <https://developer.apple.com/documentation/widgetkit/displaying-dynamic-dates>.
- **TD**: Apple, `TimeDataSource`,
  <https://developer.apple.com/documentation/swiftui/timedatasource>.
- **HIG**: Apple, Human Interface Guidelines, "Live Activities",
  <https://developer.apple.com/design/human-interface-guidelines/live-activities>.
- **AI**: Apple, `LiveActivityIntent`,
  <https://developer.apple.com/documentation/appintents/liveactivityintent>.
- **KC**: Apple, "Restricting keychain item accessibility",
  <https://developer.apple.com/documentation/security/restricting-keychain-item-accessibility>.

## Facts

- An app starts an activity only while it is in the foreground, and updates or
  ends one from the background too. (AK)
- With another activity beside it, that of the system's Personal Hotspot included,
  an activity has only its minimal presentation in the Dynamic Island, up to three
  side by side. It should say something new rather than show a logo alone. (HIG)
- The compact and minimal presentations have to fit a circle of 28 points in
  landscape, and text reads best at a medium weight or heavier. The Lock Screen's
  margin is 14 points. (HIG)
- An activity runs for eight hours at most. iOS then ends it: it leaves the
  Dynamic Island at once and the Lock Screen within four more hours. (AK)
- What an activity is given, its attributes and its state together, stays under
  4 KB. (AK)
- Its views have no network. (AK)
- iOS may refuse to start an activity whose picture is larger than the activity.
  (AK)
- The Lock Screen may cut an activity higher than 160 points. (AK)
- The expanded Dynamic Island cuts what its regions put in their corners, along a
  curve of about 26 points. Eight points in from the edges clears it. (Seen on a
  simulated iPhone, iOS 26.)
- iOS ignores animations in the views. (AK) A `ProgressView` given a
  `timerInterval` fills by itself (PV), and a timer `Text` counts by itself
  (DD), with the app asleep. So does a `Text` of `.dateRange(endingAt:)`, which
  says hours and minutes from iOS 18 on (TD). It is written in the language of the
  view's `locale`, and that is the phone's unless the view sets another: seen on a
  simulated iPhone on iOS 27.3.
- Past its `staleDate` an activity is drawn again with `isStale` set. (AK)
  iOS waits at least two minutes after an update before it does so. (Seen in the
  log of a simulated iPhone, iOS 26.)
- An ended activity stays on the Lock Screen for four hours at most, or until
  the date it was given. (AK)
- The system performs a `LiveActivityIntent` in the app's process, which it
  starts without opening the app when it does not run. (AI)
  An update made while it performs is drawn at once, not once it has ended. (Seen
  on a simulated iPhone, iOS 26.)
- A keychain item is readable with the phone locked only when it was stored as
  `kSecAttrAccessibleAfterFirstUnlock` or its this-device-only twin. (KC)
