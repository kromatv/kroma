# iOS: the sides a modal turns to

What the apps rely on when React Native's `<Modal>` opens on an iPhone, and why
every modal goes through the kit's `Modal`. Each fact names its source. Read
2026-12-21.

## Sources

- **RN**: React Native docs, "Modal", `supportedOrientations`,
  <https://reactnative.dev/docs/modal>.
- **SRC**: React Native 0.88 source,
  `React/Fabric/Mounting/ComponentViews/Modal/RCTFabricModalHostViewController.mm`
  and `RCTModalHostViewComponentView.mm` (react-native-tvos 0.88.2-0, as
  installed).
- **TF**: the TestFlight crash of build 3667216 (iPhone, iOS 27.3), read with
  `bun run ci testflight crashes` ([testflight.md](testflight.md)).

## Facts

- A modal turns only to the sides in its `supportedOrientations`. Left out, that
  is `['portrait']` on iOS. (RN)
- The modal's view controller answers iOS with those sides as they are. Only a
  debug build checks them against the sides the app allows at that moment, logs
  an error and answers every side instead; the error itself says a release
  build crashes. (SRC)
- A modal opens when its view joins a window: its view controller is presented
  from the nearest screen's. (SRC)
- A release build was closed by iOS as a modal joined the window: an
  `NSException` raised in `-[UIViewController __supportedInterfaceOrientations]`,
  inside the full screen presentation's orientation adjustment, while
  `-[RNSScreen presentViewController:animated:completion:]` presented it. The
  phone player in fullscreen allows only landscape, and every modal the app
  opened then allowed only portrait, except the player's own panel. (TF, SRC)

## What the code does with it

- The kit's `Modal` (`packages/ui/src/lib/overlay/modal.component.tsx`) passes
  every side: portrait, upside down, and both landscapes. The screen under it
  still decides which of them the app allows, so it never turns further than
  that screen.
- `kroma/no-react-native-modal` fails the lint on any other import of React
  Native's `Modal`.
