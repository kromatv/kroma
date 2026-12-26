# @kromatv/widgets

Home Screen and Lock Screen widgets, written once in TSX and drawn natively on
iOS (SwiftUI, WidgetKit) and Android (Glance), and on the web for previews.

A widget is not React Native. The system draws it on demand, in its own
process, often while the app is not running, so no JavaScript runs there. A
widget file is evaluated once, at build time, and what it returns is a tree of
plain nodes: the **template**. At run time the app, or the server, writes the
widget's **data**, already localized. Each platform has one small interpreter
that fills the template with the data and draws it. A new widget is one TSX
file; it never touches native code.

```
widget.tsx ──compile (build)──▶ widget-templates.json ─┐
                                                       ├──▶ interpreter ──▶ pixels
app or server ──publish (run)──▶ data/<kind>.json ─────┘   SwiftUI · Glance · web
```

## Writing a widget

```tsx
/** @jsxImportSource @kromatv/widgets */
import { bind, defineWidget, Widget } from '@kromatv/widgets';

export const continueWidget = defineWidget({
  kind: 'continue',
  gallery: { name: { en: 'Continue', fr: 'Reprendre' }, description: { en: '…', fr: '…' } },
  families: {
    small: {
      href: bind('first.href'),
      background: 'bg',
      render: () => (
        <Widget.Layer>
          <Widget.Artwork source={bind('first.backdrop')} scrim />
          <Widget.Column justify="end" padding="md" gap="xs">
            <Widget.Title lines={2}>{bind('first.title')}</Widget.Title>
            <Widget.Progress value={bind('first.progress')} color="accent" />
          </Widget.Column>
        </Widget.Layer>
      ),
    },
  },
});
```

The parts are plain functions: no hooks, no state, nothing re-renders. Text is
never written in a template; it is bound to data the producer has already put
in the reader's language.

## Adding widgets to an app

The config plugin compiles the app's widgets at prebuild and adds what each
platform needs: the WidgetKit extension target and the keychain group it shares
with the app on iOS, one Glance receiver per kind on Android.

```json
["@kromatv/widgets/plugin", { "entry": "./src/widgets.ts", "mark": "./assets/images/splash-icon.png" }]
```

`entry` exports `widgets`, an array of `defineWidget` results; it is run with
bun, so it may import the app's catalogs to fill the gallery texts. `mark` is a
square PNG drawn wherever a template places a `mark`; without it iOS draws an
amber square and Android the app icon. `platforms` (both by default) leaves one
out. An App Store build of the iOS extension needs its own App ID,
`<bundle id>.Widgets`, and an App Store profile for it; KROMA's release lane
registers and mints both through the App Store Connect API. The keychain group,
`<team id>.tv.kroma.widgets`, needs nothing registered: every profile allows the
team's own groups. A prebuild that changes the widgets needs `--clean`: the Xcode target is added
once.

## The two files

| File | Written | iOS | Android |
| --- | --- | --- | --- |
| `widget-templates.json` (`TemplateBundle`) | at prebuild, by the config plugin | a resource of the widget extension | `assets/` of the app |
| `data/<kind>.json` (`WidgetData`) | by the app, through `publish` | a keychain item per kind in `<team id>.tv.kroma.widgets`, with the URL and headers of each image | `filesDir/widgets/` |
| `images/<file>` | iOS: by the extension, from those URLs; Android: by `publish` | the extension's own caches | beside `data/` |

Both files are checked by the zod schemas in `src/template/schema.ts`, which is
the contract. A native interpreter that meets a `version` it does not know
draws the empty state rather than guessing.

## Nodes

Lengths are points on iOS and dp on Android. Colour, space, radius and type are
token names, looked up in the bundle's `tokens`.

| Node | Fields | Draws | SwiftUI | Glance |
| --- | --- | --- | --- | --- |
| `stack` | `axis`, `gap`, `padding`, `align`, `justify`, `fill`, `radius`, `grow`, `children` | children in a column, a row, or layered | `VStack` / `HStack` / `ZStack` | `Column` / `Row` / `Box` |
| `text` | `role`, `value`, `color`, `lines`, `align` | one run of text in a type role | `Text` + `.lineLimit` | `Text` + `maxLines` |
| `image` | `source`, `fit`, `aspect`, `width`, `radius`, `scrim`, `grow` | a picture, optionally darkened at the bottom | `Image(uiImage:)` | `Image(ImageProvider(bitmap))` |
| `progress` | `value` (0 to 1), `color`, `track` | a thin bar | a capsule track and fill | `LinearProgressIndicator` |
| `spacer` | `size` | fixed space, or all the room left | `Spacer` / `.frame` | `Spacer` |
| `mark` | `size` | the KROMA mark | bundled asset | bundled drawable |
| `link` | `href`, `child` | makes its child a tap target | `Link` | `clickable(actionStartActivity(uri))` |
| `each` | `of`, `limit`, `child` | the child once per item of a list | resolved before drawing | resolved before drawing |
| `when` | `test`, `child`, `otherwise` | one branch | resolved before drawing | resolved before drawing |

Layout rules every interpreter keeps. The web interpreter in `src/web/` is the
reference: it lays a widget out the way SwiftUI would.

- A `layer` is as big as its first child, and every later child fills that
  frame (SwiftUI `first.overlay { rest }`). Place content with a `column` or
  `row` inside it.
- `align` is the cross axis (`stretch` fills it); `justify` is the main axis,
  and `between` pushes the first and last children to the ends. Both default
  to `start`.
- A node takes all the room it is offered in a direction when it is flexible
  there, the way SwiftUI sizes a view:
  - a `progress` across its width;
  - an `image` with neither `aspect` nor `width` both ways, with only `width`
    in height, with only `aspect` across its stack (its other side follows
    from the ratio);
  - a `spacer` with no `size` along its stack's axis;
  - a stack whichever ways any of its children is, and along its own axis when
    `justify` is not `start`; a `layer` as its first child; a `link` as its
    child;
  - anything with `grow` along its parent's axis.

  Flexible children share what is left equally; text shrinks, and is cut with
  an ellipsis, before an image with a fixed size does.
- An `image` with neither `aspect` nor `width` fills its frame and is cropped
  (`cover`) or letterboxed (`contain`). Interpreters decode images down to the
  frame's size: a widget process has little memory.
- `scrim` is a gradient from the bottom in `tokens.colors.bg`, through the
  stops in `tokens.scrim` (`at` is the distance from the bottom edge, as a
  fraction of the height). The kit's ramp is 94% at the bottom edge, 86% at
  30%, 66% at 55%, 24% at 75% and clear from 92%: dark enough that a two-line
  title, its detail line and a bar stay above 4.5:1 on a pure white picture.
- A `progress` bar is 4 points thick with round ends, `color` `accent` on
  `track` `borderStrong` unless the node names others.
- A text without `color` takes its role's ink: `heading` and `subtitle`
  `textMuted`, `title` `text`, `detail` `textDim`.
- `fill` on the family's root is the widget's container background (iOS 17
  `containerBackground`).
- On the Lock Screen every colour is white at the token's own alpha, `fill` and
  `scrim` are dropped, and images and the mark are drawn in grey.

## Resolving data

`resolveFamily` in `src/resolve/resolve.ts` is the reference; the Swift and
Kotlin resolvers follow it and are tested against the same cases.

- A binding is a dotted path (`items.0.title`). Inside `each` it reads the
  current item; a leading `/` reads the root.
- A missing text is the empty string. A number bound to text is printed as is.
- A missing or empty image `source` removes the image.
- `progress` clamps to 0..1; anything that is not a number is 0.
- `when` is true for a non-empty string, a non-zero number, `true`, a
  non-empty list and any object.
- A `link` whose `href` resolves empty draws its child without a target.
- `each` draws at most `limit` items, in order, inline in the parent stack.
- A family's content that resolves to several nodes is wrapped in a column.

## Families

| Family | iOS | Android |
| --- | --- | --- |
| `small` | `systemSmall` | 2 x 2 cells |
| `medium` | `systemMedium` | 4 x 2 cells |
| `large` | `systemLarge` | 4 x 4 cells |
| `extraLarge` | `systemExtraLarge` (iPad) | not offered |
| `circular`, `rectangular`, `inline` | Lock Screen accessories | not offered |

On iOS a `small` widget has one tap target, the family's `href`; `link` nodes
inside it are ignored by the system. On the Lock Screen and in iOS 26's tinted
and clear Home Screen styles, the system recolours the widget: interpreters
drop `fill` and `scrim` and draw images desaturated there.

Glance draws with RemoteViews, which sets limits the template must stay under
on Android: at most ten children in a stack (five with `justify="between"`,
which adds a spacer between each), no `lineHeight` or `tracking`, and only
images the app downloaded beside the data, never a URL.

## Previewing on the web

`@kromatv/widgets/web` draws a widget with React Native primitives, so it runs
through react-native-web in a browser, in the kit and in screenshots:

```tsx
<WidgetPreview bundle={bundle} kind="continue" family="medium" data={data} imageUrl={(file) => url} onOpen={open} />
```

It draws the family at its size on a 430-point iPhone (`FRAMES`), and the Lock
Screen families in the system's white.

## Publishing data

The native module `KromaWidgets` (this package's `ios/` and `android/`):

| Call | Does |
| --- | --- |
| `publish(kind, json, images)` | downloads each `{ url, file, headers? }` not already on disk, writes `data/<kind>.json` atomically, removes images no data file names any more, and redraws that kind |
| `clear()` | removes every data file and image, and redraws every widget (sign-out) |

The producer names image files after their content (a hash of the URL and the
width it asked for), so a republish downloads only what changed.

## Live Activities

An iPhone keeps something under way in the Dynamic Island and on the Lock Screen.
Android has nothing like it that an app draws itself, so these are written in
SwiftUI (`ios-extension/Sources/KromaActivitiesUI/`) and take their colours from
the same tokens as the widgets. There are two kinds: `downloads`, and `remote`, the
film on the TV this phone drives with the buttons of a remote.

`@kromatv/widgets/activities` gives the app its `activities`, or null where there
are none:

| Call | Does |
| --- | --- |
| `show({ activity, picture })` | starts the activity of `activity.kind`, or brings it up to date |
| `end(kind, last?)` | takes it away at once, or half an hour after it last says `last` |
| `onPress(kind, answer)` | hears its buttons, the press that started the app included |

- `elapsed` of `total` seconds give the bar. While the activity `runs`, iOS fills
  it and counts the time left by itself, so nothing is sent while the app sleeps,
  and `show` leaves out a moment iOS already shows.
- The picture is fetched by the app and kept, small, in the keychain group the
  widgets use: the views have no network.
- A button runs `PressActivityIntent`. The extension declares it so the button has
  an intent to name, the app (`clients/mobile/app-intents/`) one of the same name
  and parameter, which is the one iOS runs, in the app's process.
- JavaScript answers the buttons of the downloads, started for it if need be. The
  buttons of the remote are answered natively, by
  `clients/mobile/modules/tv-remote/`: the TV hears them in a fraction of a second
  with the app closed. That code moves the activity through `ActivityStore`'s
  `moment(of:)`, `say(_:for:)` and `end(_:)`.

What iOS allows and does is in
[`docs/reference/ios-live-activities.md`](../../docs/reference/ios-live-activities.md).
