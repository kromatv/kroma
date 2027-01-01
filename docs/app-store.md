# KROMA on the App Store

The page of the iPhone, iPad and Apple TV app lives in the repository, under
[`fastlane/metadata/apple`](../fastlane/metadata/apple), one folder per language
as App Store Connect spells it (`en-US`, `fr-FR`):

| File | What | Apple's limit |
| --- | --- | --- |
| `subtitle.txt` | the line under the app's name, one for both platforms | 30 characters |
| `<platform>/promotional_text.txt` | above the description, can change without a new version | 170 |
| `<platform>/description.txt` | the description | 4000 |
| `<platform>/keywords.txt` | search words, separated by commas without spaces | 100 |
| `ios/iphone/*.jpg` | screenshots, 1320 × 2868 | 10 |
| `ios/ipad/*.jpg` | screenshots, 2064 × 2752 | 10 |
| `tvos/apple-tv/*.jpg` | screenshots, 3840 × 2160 | 10 |

`<platform>` is `ios` or `tvos`. The number in a picture's name is its place on
the page. Apple scales these sizes down for the smaller screens. The pictures
come from [kroma-art](https://github.com/kromatv/kroma-art), like the
[Google Play ones](../store/google-play/README.md), under the same rule about
which films they may show.

Apple refuses a page that names another platform, so the texts speak of iPhone,
iPad and Apple TV only.

## Sending it

`app-store.yml` sends the page when a change to it reaches `main`, or by hand
with `gh workflow run app-store.yml`. It runs `bun run ci app-store send`, which
changes the version nobody submitted yet, for iOS and for tvOS:

- It writes the subtitle, the promotional text, the description and the
  keywords. A language the version does not have is added.
- It replaces the screenshots of a size when one differs, and removes the sizes
  the repository does not have.
- It does not submit a version, and leaves a page Apple already has alone. The
  run's summary then says "no version open for changes".

The app's name, the category, the age rating, the privacy answers, the URLs and
the review notes stay in App Store Connect.

## A release

When `deploy.yml` has published a stable release, `public-stores.yml` runs
`bun run ci app-store submit`, for iPhone and iPad and for Apple TV:

1. It takes the version nobody submitted yet and gives it the release's number,
   or makes a new one once the last is public.
2. It takes the build the promoted run sent to Apple. A run sends none when the
   app had not changed [since the last one sent](ci.md#testflight-canary-on-a-push-beta-each-night),
   so it then takes that one: the newest of this version whose number is not
   above the run's. It waits for Apple to process it, at most 45 minutes, and
   stops at once on one Apple refused.
3. It writes the page as above. An update also gets what is new from
   `releases/<version>/store`, see [the store
   texts](release-notes.md#the-store-texts). Apple refuses that text on the
   first version of an app, so it is left out there.
4. It attaches the build and sends the version to App Review.

A version the run made itself goes public as soon as Apple approves it. One that
was already open keeps the choice made under "App Store Version Release" on App
Store Connect. The first version of the app is set there to a manual release, so
somebody presses "Release" on the day it opens.

A platform Apple refuses does not hold the other back. The job then fails with
Apple's own words, such as a form that is not filled in. A version Apple already
has is left alone, so the workflow can be run again:

```sh
gh workflow run public-stores.yml -f build_run_id=<the run deploy.yml promoted>
```

It is off until the repository variable `APP_STORE_READY` is `true`. Before that,
fill in on App Store Connect what the repository does not hold: the price, the
countries, the age rating, the privacy answers and the review sign-in.

The calls are Apple's [App Store
versions](https://developer.apple.com/documentation/appstoreconnectapi/app-store-versions)
and [review
submissions](https://developer.apple.com/documentation/appstoreconnectapi/review-submissions).

## Checking

`bun run ci app-store check` reads the listing without a key and refuses a text
over Apple's limit. The tests of `packages/ci-tools` do the same on every pull
request.
