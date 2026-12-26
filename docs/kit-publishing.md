# Publishing `@kromatv/ui`

The kit leaves this repository as a built package. The workspace stays
`private` and is consumed as source here, exactly as `@kromatv/sdk` works
(`docs/module-sdk-publishing.md`): `bun run kit:stage --version X.Y.Z` assembles
`packages/ui/dist`, and that directory is what `npm publish` takes.

```bash
bun run kit:stage --version 0.1.0   # assemble packages/ui/dist
bun run kit:smoke                   # install the tarball outside the repo and build it
```

`release.yml`'s **Design system** job runs both on every push and uploads the
tarball as the `kroma-ui` artifact. The **npm packages** job publishes it:
`X.Y.Z-canary.<build>` under the `canary` dist-tag from a push to `main`, and
`X.Y.Z` under `latest` from a stable tag, on the same channel rules as the SDK.
It publishes through `bun run ci npm publish`, with trusted publishing only and
a canary only when the content hash changed; the setup, including the first
version of the package by hand, is in `docs/module-sdk-publishing.md`.

## What the staged package is

| In it | From |
|---|---|
| `kit.js` and the module tree beside it | a Vite library build of `src`, `preserveModules` |
| `native/` | the same build under `KROMA_UI_TARGET=native` |
| `*.d.ts` | `tsc --project tsconfig.dist.json` |
| `styles.css` + `fonts/` | `vite/tokens.ts`, with the faces copied beside the sheet |
| `package.json` | written by `scripts/stage.ts`, not the workspace one |

Two builds of one source, because the resolution rules that make this kit
universal have to be settled by somebody and it should not be the consumer. The
web build lands `react-native` on `react-native-web` and picks `.web.*` over its
native sibling; the native build keeps React Native external and picks the plain
file, which is Metro's order. Each subpath exports both, `react-native` ahead of
`default`, and one set of declarations answers for both because the API is the
same.

Both resolve `#ui/*`, though the emitted declarations still spell it, which is
why the staged `package.json` keeps an `imports` map pointing at the package's
own files.

Both run the React Compiler, the same pass every shell here runs over the
source, so a consumer gets the memoised components without compiling
`node_modules` itself. The compiled files import `react/compiler-runtime`, which
stays external.

Every peer is optional but `react`: a browser app installs `react-dom`,
`react-native-web` and `@tabler/icons-react`, a native one installs React Native,
`react-native-svg` and Tabler's native set, and neither is asked for the other's.
`react` is `>=19.2`: the source calls `useEffectEvent` and renders `Activity`,
and both arrived in 19.2.

## Consuming it

```tsx
import '@kromatv/ui/styles.css';
import { Button, Text } from '@kromatv/ui';
```

The stylesheet is a real file because the `@import "@kromatv/ui/css"` directive
is expanded by a Vite plugin that only exists in this repo. A consumer needs
`react-native` aliased to `react-native-web` and `global` defined as
`globalThis`, which is the same two lines every browser target here already
carries (`packages/bundler/src/rnw.ts`).

The workspace packages the kit bundles (`client`, `core`, `i18n`, `spatial-nav`)
ship their declarations beside their JS, and `stage` rewrites every
`@kromatv/<name>` specifier in the emitted `.d.ts` files to a relative path,
failing the stage if one is left. None of those names is on npm, so a bare one
would resolve to `any` in a consumer. `kit:smoke` type checks a file of kit types
that must not be `any`.

## What the staged package deliberately drops

The brand intro's two films are 11.5 MB, and `<KromaIntro>` hands off at once
when it has no film to play. A design system shipping someone else's logo reel
is 11.5 MB nobody asked for, so the build strips both. A consumer who wants a
film passes its own through `videoSrc`.

## Icons

The staged package carries the 152 glyphs the kit's own components draw, one
default import each, so a consumer's bundler keeps only what it renders. The
subset is computed by `scripts/icon-subset.ts`, which differs from the pass in
`@kromatv/ui/bundler` in one way that matters: it emits bare specifiers into
Tabler rather than the absolute path each glyph resolved to on the machine that
built it.

A name the kit never draws gets the `?` fallback. Widen the set with the glyphs
you need and pay for those alone:

```tsx
import { IconHeart } from '@tabler/icons-react';
import { createIconLibrary, IconLibraryProvider } from '@kromatv/ui';
import { useState } from 'react';

function App() {
  const [library] = useState(() => createIconLibrary({ glyphs: { IconHeart } }));
  return <IconLibraryProvider library={library}>{/* your app */}</IconLibraryProvider>;
}
```

`IconName` is derived from a type-only namespace import of Tabler, so it always
covers the whole set: a name outside the subset typechecks and draws the
fallback, which is what lets an icon name arrive from data.

## Flags

`country-flag-icons` is a dependency of the staged package, not part of it. The
web build keeps each country's square flag a bare
`import('country-flag-icons/string/1x1/<code>')`, so a consumer's bundler gives
every flag a chunk of its own and a browser fetches one the first time it is
drawn. The native build imports the whole set, as the source does. Only the
two-letter codes, the ones the kit asks for, become imports: the rest of the
folder (the subdivision flags and the index) resolves to an empty module,
because two of the subdivisions are missing from the package's `exports`.

`stage` fails when a build writes any file under `node_modules`, because
`npm pack` leaves every such folder out of the tarball. A dependency the source
reaches by a path rather than by its name lands there; make it external.

## Words

The kit's own chrome says about 95 phrases. In this repo they come from KROMA's
catalogs; the published package arrives with none and is given them, because a
design system that ships someone else's catalogs is carrying their whole
vocabulary to say ninety-five things.

```tsx
import { createI18n, I18nProvider } from '@kromatv/ui/i18n';

const i18n = createI18n({
  catalogs: { en: { 'player.play': 'Play' }, sv: { 'player.play': 'Spela' } },
  defaultLocale: 'en',
});

<I18nProvider i18n={i18n} locale="sv">{children}</I18nProvider>;
```

`createI18n` is re-exported from the package, so there is no second install. A published kit component outside a provider renders each key as itself.
Pass the instance as an `i18n` prop so separate app roots retain their own
catalogs; the former global `setKitI18n` registration is removed. `src/services/i18n-instance.ts` names the
instance for this repo and the build swaps it for the published one, the same
way `glyph-source.ts` is swapped for the icon subset.

`genreIcon` is swapped too, and answers `undefined`: it maps KROMA's own genre
vocabulary, and resolving a genre written as a display name goes back through
the catalogs. Moving it out of the kit is the honest fix; it has eight call
sites across web, tv and mobile.

## What is still rough

- **The native half is built but unproven.** `kit:smoke` installs the tarball
  into a Vite app, so the web build is exercised on every push; nothing yet
  mounts the native one under Metro.
- **`<KromaIntro>` ships without a film.** Both encodes are stripped, so the
  component hands off at once unless the consumer passes `videoSrc`.

## Root defaults

Wrap the app in `KitProvider` with a stable config, rather than calling global
capability setters. For example:

```tsx
import { configureKit, KitProvider } from '@kromatv/ui';
const config = configureKit({ formFactor: 'browser', surfaces: 'auto' });

function Root() {
  return <KitProvider config={config}><App /></KitProvider>;
}
```

Native hosts pass `image` and `frost` components through the same config. Nested
providers can state a TV form factor while inheriting the host's native backends.
