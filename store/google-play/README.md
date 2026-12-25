# Google Play store assets

One listing for `tv.kroma.app`, with separate mobile and Android TV releases.

The listing copy and the pictures use the Fastlane metadata layout under
[`fastlane/metadata/android`](../../fastlane/metadata/android). Both `en-US` and
`fr-FR` contain:

| Asset | File | Size |
| --- | --- | --- |
| App icon | `icon.png` | 512 × 512 |
| Feature graphic | `featureGraphic.jpg` | 1024 × 500 |
| TV banner | `tvBanner.jpg` | 1280 × 720 |
| Six phone screenshots | `phoneScreenshots/` | 1440 × 2560, 9:16 |
| Four tablet screenshots | `tenInchScreenshots/` | 1440 × 2560, 9:16 |
| Six TV screenshots | `tvScreenshots/` | 1920 × 1080, 16:9 |

The files are numbered in the order the store shows them. The French pictures
have French captions and the app itself in French. The listing text explains
that KROMA requires a compatible server and the user's own media.

## Where the pictures come from

The feature graphic, the TV banner and the phone pictures are made in
[kroma-art](https://github.com/kromatv/kroma-art), in `brand/`: a rendered scene
with empty screens, the captions, and frames of the app laid into the screens. A
new version of the app or a new caption needs no new render. The tablet and TV
pictures are frames of the app alone. The larger originals of all of them stay
in that repository.

## What a screen may show

The app is photographed on a throwaway server whose library is only Blender open
movies under CC BY, with no household account, so no commercial artwork reaches
the listing. Two of Blender's films are not under that licence and stay out:
Agent 327, whose licence forbids changing it, and The Daily Dweebs. Do not
photograph the built-in demo catalogue, which seeds commercial posters. Avoid
detail pages with cast photos, so no real person appears.

The films are © Blender Foundation, [studio.blender.org](https://studio.blender.org/films/),
CC BY 4.0.

## Console upload

Upload the default English metadata and images first, then add the French
translation. Keep the screenshots in their numbered order. The phone images
belong only in the phone slots, the tablet ones in the 7-inch and the 10-inch slot. These files
prepare the listing; they do not publish a release or enroll testers.
