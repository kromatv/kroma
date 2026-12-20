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
Documented. Not yet seen on a device or a simulator.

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

Seen on Maxime's Mac, Xcode 27.3, 2026-12-20.

- The iPhone Duo device type is `com.apple.CoreSimulator.SimDeviceType.iPhone-Duo`
  (model `iPhone19,4`) and needs an iOS 27.1 or later runtime: the iOS 27.0
  runtime does not list it.

## Open questions

- Whether the safe-area insets include the vertical bar on the inner display in
  landscape. The book pose pads the stage by them on the assumption that they
  do.
- How wide the division's frame is, margins included, on a real device.
