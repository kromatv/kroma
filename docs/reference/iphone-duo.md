# iPhone Duo

What iOS tells an app about the iPhone Duo's two displays and its fold, as
`clients/mobile` relies on it to lay the player out around the fold. Each fact
names its source and how it is known. Read 2026-12-20.

## Displays and poses

Sources: Apple's
[Designing for iPhone Duo](https://developer.apple.com/design/human-interface-guidelines/designing-for-iphone-duo)
(new page, 2026-09-09) and
[Preparing your app for iPhone Duo](https://developer.apple.com/documentation/technologyoverviews/preparing-your-app-for-iphone-duo).
Documented.

- The outer display is compact width and the inner display regular width.
  People hold the device partly folded like a book, set it down on a surface,
  or stand it on its edges.
- An app built with Xcode 26 or earlier does not extend under the status bar
  and the camera. The release job builds with Xcode 27
  (`.github/workflows/_release-mobile.yml`, runner `xcode-27`).
- The HIG asks for small adjustments rather than rearrangement as the device
  folds, and for an even number of columns in a grid so it divides cleanly at
  the fold.
- An overlay arrangement view, when the device is partly open, "places the
  primary view in the trailing or bottom part of the display relative to the
  fold, and the secondary view in the leading or top part". The player follows
  it: the picture is the secondary view, the controls the primary one.

## The fold

Sources: the UIKit reference for
[`reservedRegionsOfKind:`](https://developer.apple.com/documentation/uikit/uiview/reservedregionsofkind:)
and [`UIViewReservedRegion`](https://developer.apple.com/documentation/uikit/uiviewreservedregion),
and the iOS 27.3 simulator SDK's `UIKit.framework/Headers/UIView.h` (lines
760 to 776) and `UIViewReservedRegion.h`, read on Xcode 27.3 (27C47).
Documented, and read from the SDK headers.

- The fold is a reserved region of kind `+[UIViewReservedRegionKind
  divisionRegionKind]`. `-[UIView reservedRegionsOfKind:]` returns the active
  regions of a kind that overlap the view, each `frame` in the view's
  coordinate space with its margins included.
- A division is active only while the device is partly open: inactive when it
  is closed and when it is fully open.
- The header: "If you call this method from layoutSubviews(), UIKit calls
  layoutSubviews() again when the reserved regions change."
- Every one of these is `API_AVAILABLE(ios(27.1))`. `AvailabilityVersions.h`
  in the 27.3 SDK defines `__IPHONE_27_1` as 270100. The pull request job
  `Mobile iOS compile` runs on `macos-26`, whose newest Xcode is 26.6 (iOS 26.5
  SDK), so `clients/mobile/modules/window-fold/ios/KMFoldRegions.m` compiles the
  call only when the SDK defines `__IPHONE_27_1`, and the PR job never compiles
  that branch.
- The player is a `fullScreenModal`, and for `UIModalPresentationStyle.fullScreen`
  "the views belonging to the presenting view controller are removed after the
  presentation completes"
  ([reference](https://developer.apple.com/documentation/uikit/uimodalpresentationstyle/fullscreen)).
  A view inside the app's screens would stop hearing the fold while the player
  is up, so the module watches from a transparent view of its own, the key
  window's first subview.

## Bars on the side

Sources: the two Apple pages above, and the SDK's `UIVerticalBarEdge.h`.
Documented, and the insets seen on the simulator (below).

- On the outer display, and on the inner display in landscape, the system
  stacks the Dynamic Island, the status bar, the toolbar and the tab bar
  vertically on one side. The inner display in portrait keeps horizontal bars.
  The side follows the hardware (the camera) and stays the same in
  right-to-left languages.
- The system moves only its own bars: a tab view or a navigation container.
  KROMA draws its own tab bar, so the system leaves it where it is.
- The items of a bar from the bottom of the screen go to the foot of the
  column, and primary navigation such as Back to its head (the HIG page).
  KROMA stands its tab pill upright at the foot of the column
  (`clients/mobile/src/lib/bar-column.ts`).
- KROMA finds the column from the safe area: an inset on one side only. On the
  simulator the closed outer display and the inner display in landscape both
  report 84 points on the right and none on the left. That this inset is the
  column is inferred: an iPhone held sideways is inset on both sides, and an
  iPad on neither.
- `UITraitCollection.verticalBarEdge` is `UIVerticalBarEdgeUnspecified` (0),
  `Leading` or `Trailing`, and `systemTraitsAffectingVerticalBarEdge` lists the
  traits to register for its changes. iOS 27.1 and later.

## Simulator

Seen on Maxime's Mac, Xcode 27.3 with the iOS 27.3 simulator runtime (24C64),
2026-12-20. Measured in a Release build of `clients/mobile`, from
`useWindowDimensions`, `useSafeAreaInsets` and the fold module, in points.

- The iPhone Duo device type is `com.apple.CoreSimulator.SimDeviceType.iPhone-Duo`
  (model `iPhone19,4`) and needs an iOS 27.1 or later runtime: the iOS 27.0
  runtime does not list it.
- The simulator app is Device Hub. Its posture control opens, closes and folds
  the device; `xcrun simctl` has no posture command, and Device Hub's menus
  have none either.
- The device has two displays, `primary` (outer) and `primary-1` (inner), so
  `xcrun simctl io` needs `--display` to take a screenshot.

| Pose | Window | Safe-area insets | Fold band |
| --- | --- | --- | --- |
| Closed, outer display | 466 x 678 | right 84, bottom 34 | none |
| Open flat, inner display | 951 x 669 | not recorded | none |
| Partly open like a book (110 degrees) | 951 x 669 | right 84, bottom 34 | x 455.5, y 0, 40 x 669 |
| Partly open, inner turned upright (90 degrees) | 669 x 951 | top 82, bottom 34 | x 0, y 455.5, 669 x 40 |

- The inner display is wider than it is tall when the device is held upright,
  so a phone held as usual opens onto a landscape window.
- The safe-area insets include the column of bars on the side: 84 points on the
  right, the camera's side, on the outer display and on the inner display held
  upright. Turned upright, the inner display keeps its bars at the top.
- The fold band arrives in window points, centered on the crease, 40 points
  wide.
- One or two renders after a change still carry the previous band, for less
  than 30 ms, before the new one arrives.
- Opened flat and turned a quarter at a time, Safari turns to all four sides,
  so iOS lets the inner display turn upside down.
- In the fullscreen player on the inner display the clock still shows, in a
  pill over the top right corner of the picture.

## Turning to every side

Sources, read at the versions the app pins: react-native-screens 4.30.0
`ios/RNSScreen.mm` (`UIInterfaceOrientationMask:`), expo-screen-orientation
58.0.3 `ios/ScreenOrientationUtilities.swift`,
`ios/ScreenOrientationViewController.swift` and
`ios/ScreenOrientationRegistry.swift`.

- A screen's `orientation: 'default'` is `UIInterfaceOrientationMaskAllButUpsideDown`
  on iOS, and `'all'` is `UIInterfaceOrientationMaskAll`.
- expo-screen-orientation takes a positive bottom safe-area inset for a notch,
  and on such a device refuses a lock that includes upside down (`lockAsync`
  throws). `unlockAsync` sets every side but upside down and asks the window to
  turn to one of them. The iPhone Duo has a bottom inset, so this module can
  never let it turn upside down.
- While a react-native-screens screen sets an orientation, the module's root
  view controller answers with that screen's mask, and its own locks only nudge
  the window. KROMA's stacks always set one, so where the window turns freely
  the pages and the player ask for `'all'` and leave the module alone.
- Before this, KROMA turned to three sides of the open inner display on the
  simulator and stayed sideways on the fourth, upside down.

## Open questions

- How wide the division's frame is, margins included, on a real device.
- Whether the whole column of bars stays while the status bar is hidden, as in
  the fullscreen player, or only the clock.
