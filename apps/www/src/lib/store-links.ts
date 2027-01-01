/**
 * Each TestFlight group serves both Apple platforms: an Apple TV cannot open a
 * link, so a tester joins on a phone and the television offers the same app.
 * The beta gets a build each night the app changed, the canary one per change.
 * Google Play's closed test takes two steps: the group grants access, the opt-in
 * page turns it on for that Google account.
 */
export const join = {
  testflight: 'https://testflight.apple.com/join/ZjgQdunW',
  testflightCanary: 'https://testflight.apple.com/join/wxUevnw1',
  playGroup: 'https://groups.google.com/g/kroma-android-beta',
  playOptIn: 'https://play.google.com/apps/testing/tv.kroma.app',
  playStore: 'https://play.google.com/store/apps/details?id=tv.kroma.app',
} as const;
