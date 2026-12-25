# Google Cast: what its library sends to Google

What the Google Cast library inside the phone app reports to Google on its own,
what we switch off, and what the App Store's and Google Play's privacy forms
must therefore say. Each fact names its source. Read 2026-12-25.

## Sources

- **CAST-ANDROID**: "Cast SDK Google Play Data Safety Section",
  <https://developers.google.com/cast/docs/android_sender/data_disclosure>.
- **CAST-IOS-OPTIONS**: the `GCKCastOptions` class reference,
  <https://developers.google.com/cast/docs/reference/ios/interface_g_c_k_cast_options>.
- **CAST-IOS-LABEL**: `NutritionLabel.txt` and `PrivacyInfo.xcprivacy`, the two
  files Google ships inside the `google-cast-sdk` 4.8.4 pod.

## Android phones and tablets

- `play-services-cast-framework` reports generic discovery events, session
  events, information about the device and about the app that casts. (CAST-ANDROID)
- The reports go to a Google log server, encrypted in transit. Google says they
  hold nothing that can be traced back to a person, and keeps them briefly before
  it adds them up. (CAST-ANDROID)
- Neither the developer nor the user can opt out, or have the data deleted.
  (CAST-ANDROID)
- Google Play's Data safety form therefore declares **App activity, App
  interactions**: collected, not optional, for analytics.

## iPhone and iPad

- Google's own label for the library lists a device identifier, diagnostic data
  and product interaction, none of them linked to a person or used for tracking.
  (CAST-IOS-LABEL)
- `GCKCastOptions.disableAnalyticsLogging`, off by default, stops the collection
  of diagnostic data. (CAST-IOS-OPTIONS)
- `react-native-google-cast` has no setting for it, so
  `clients/mobile/plugins/with-quiet-cast.ts` adds the line to the AppDelegate
  that library's own plugin writes. It has to come before that plugin in
  `app.json`: Expo runs the last one listed first.
- Google does not say what is left once the option is on, so the App Store's
  privacy answers still declare **Product Interaction**, for analytics, not
  linked, not used for tracking.

## Everywhere else

The television apps and the desktop app carry no Cast library. In Chrome the web
client loads Google's script from `www.gstatic.com`
([google-cast-web-sender.md](google-cast-web-sender.md)).
