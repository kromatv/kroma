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
- It never submits a version, and leaves a page Apple already has alone. The
  run's summary then says "no version open for changes".

The app's name, the category, the age rating, the privacy answers, the URLs and
the review notes stay in App Store Connect.

`bun run ci app-store check` reads the listing without a key and refuses a text
over Apple's limit. The tests of `packages/ci-tools` do the same on every pull
request.
