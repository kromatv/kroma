<div align="center">
  <img src="../../.github/assets/logo.svg" alt="KROMA" height="52">
  <h1>@kromatv/site</h1>
  <p><i>The KROMA showcase site, kroma.tv. Marketing pages + an MD/MDX blog, prerendered to static HTML on Cloudflare.</i></p>
</div>

> Part of the [KROMA](../../README.md) monorepo. It reuses the design system from
> [`@kromatv/ui`](../../packages/ui/README.md): the same deep-charcoal + amber
> tokens, the same two type families, so the site renders in the exact brand of
> the app, with no second source of truth.

## What it is

A TanStack Start app built in mostly static mode: every page is prerendered
to its own `index.html` at build time, so Cloudflare serves it straight from the
edge. A worker runs first for `/api/*` alone, because the release feed needs a
GitHub token.
Chosen because it matches the house web stack ([`clients/web`](../../clients/web) is also
TanStack Start) while giving a marketing site the SEO of real per-page HTML.

- **Framework:** TanStack Start + TanStack Router (file-based routes in `src/routes`).
- **Styling:** Tailwind v4, importing `@kromatv/ui/css` (the kit's
  `@theme`): utilities like `bg-bg`, `text-accent`, `font-display` are the KROMA tokens.
- **Blog:** `.mdx` files in [`content/blog/`](./content/blog), compiled with
  `@mdx-js/rollup` (frontmatter, GFM, anchored headings, Shiki code). See the
  [authoring guide](./content/blog/README.md).
- **i18n:** [Paraglide JS](https://paraglidejs.com): English at the root, every
  other locale under its own prefix (`/fr`, `/fr/download`). The locale is a pure
  function of the URL, so each one prerenders to its own HTML. See [Languages](#languages).

## Develop

```bash
bun install                          # from the repo root, once
bun run --filter '@kromatv/site' dev   # http://localhost:3100
```

Other scripts (run with `bun run --filter '@kromatv/site' <script>`):

| Script | What it does |
| --- | --- |
| `dev` | Vite dev server on :3100 |
| `build` | Prerender every page → `dist/client` (static) |
| `preview` | Serve the built output locally |
| `preview:edge` | Serve it through `wrangler dev` (the real edge runtime) |
| `paraglide` | Recompile the message catalogs into `src/paraglide` |
| `typecheck` | `paraglide` + `tsc --noEmit` |
| `deploy` | Build, then `wrangler deploy` |

The social cards are not a script: `ogPlugin()` redraws them during `build`, one per page in English
and in French, at `/cards/<page>.jpg` and `/cards/<page>.fr.jpg`. The scenes are in `vite/cards/`, made
without words in [kroma-art](https://github.com/kromatv/kroma-art) (`brand/`), and the words are in
`src/lib/share-cards.ts`. A page picks its card with `seo({ card })`. The other KROMA sites show the same
cards by their address, so a card is never renamed.

## How a page looks

Every page is built from the same few pieces, so a new one does not invent its
own look.

- **Titles** come from [`title.component.tsx`](./src/components/title.component.tsx):
  `HeroTitle` once at the top of a stage page, `PageTitle` on the others, `Title` for a
  band, `Lead` for the sentence that goes with it. No small label above. A `HeroTitle` is as
  large as its longest word allows, in every language, so keep it under six words.
- **The top of a page** is `LitTop`. It has one colour of the ring, the one its Kromie
  wears: the beams are mostly that colour, and the title catches a little of it on the side
  of the light. That is the only title with a colour in it, and it never has two.
- **A band** is `Section`: its title on the left, its lead on the right, its
  content under both. Rows and columns are separated by a hairline, not boxed.
  The bands of the home page centre their words over a wide scene instead.
- **A panel** ([`panel.component.tsx`](./src/components/home/panel.component.tsx))
  is the one box there is: a title, a sentence and a scene, lit from below in one
  colour of the ring. It holds a picture, never an icon and three lines of text.
- **The colour is in the light.** Links, bullets and icons are neutral. The six
  colours of the KROMA ring belong to the beams and to the scenes, and amber to
  the one button that matters on the page.
- **A stage page** is always dark, like a cinema: its route sets
  `staticData: { stage: true }`. The others follow the reader's theme.

### The beams

The beams of the KROMA intro come out of a point on the page and cross it. They
are one fragment shader on a WebGL 2 canvas, in [`src/lib/beams/`](./src/lib/beams).

| File | What it holds |
| --- | --- |
| `beams.frag.glsl` | the light itself: six wide lobes, the streaks and what is behind the words |
| `voyage.ts` | where the beams are after a number of seconds: a burst, then a drift |
| `beams.ts` | puts the canvas, the lamp and the words together, draws only while in sight, and gives the pixels back when it is not |

[`pace.ts`](./src/lib/pace.ts) lowers the resolution on a device that draws too slowly, for the
beams and for the scenes.

`useBeams()` gives a component the refs to place: the `canvas`, the `lamp` the
light comes from, and the `words` it stays dim behind. `useBeams(color)` lets one colour
of the ring lead. `LitTop` is the top of a
page with beams, `LitName` the end of one. A reader who asked for less motion sees
the beams already out and still, and so does one whose device has no graphics card. A
browser without WebGL 2 sees the page without them.

### The scenes

The home page explains KROMA with live 3D scenes: real devices on a dark stage, in the
light of what is on their screens. The Kromies live in them, KROMA's six plush mascots: the
ring itself with a face in the middle, two arms and two feet. In a scene they face the
reader, because the ring has no face from behind, and their feet touch the ground. The
screens show the real apps, photographed. KROMA is software, so it is an app icon or
something on a screen, and no device carries its logo or the one of its maker.

A scene is drawn while the reader looks at it. `SceneView` is the room for one. It holds a
still picture, fetches the live scene when the reader comes within half a screen of it, and
gives back its memory once they have gone past. A scene that they fly past is not fetched,
and [`travel.ts`](./src/lib/travel.ts) says where they are going. The picture stays for a
reader who asked for less motion and on a device that cannot draw the scene:
[`device.ts`](./src/lib/device.ts) looks for a graphics card, and remembers a scene that was
still too slow at half its sharpness. It is `<name>.webp` in
[`src/assets/home/`](./src/assets/home), and `<name>-tall.webp` on a phone: take both again
when the scene changes.

| Piece | What it is for |
| --- | --- |
| `LiveScene`, `FilmScene` | the room for a scene that has a still of its own, and the same with a film to play in it. `live` is the scene, in a chunk of its own |
| `onStage(framings, Things)` | makes a scene out of its things: the canvas, the lamps, and a camera that shows as many metres of the stage as `framings` says |
| `SceneCanvas` | the canvas under it: it draws nothing off the screen or once the reader stopped it, and less sharply on a device that is too slow. `lights` is there before what the scene has to fetch, so that nothing is compiled twice |
| `usePicture`, `usePictures`, `useSlides` | the pictures a scene is dressed in, on the graphics card and nowhere else. `useSlides` is for a screen that shows one after the other, and holds three at most |
| `useStart` | plays a film for as long as the scene is seen |
| `MirrorFloor` | the polished floor. All that stands on it is seen again in it, drawn for every second picture |
| [`components/devices/`](./src/components/devices) | a television, a laptop, a tablet, a phone, a handheld console and the machine KROMA runs on, to their real sizes, in metres. A `Screen` is what one shows, under a glass that reflects the lamps of [`studio.ts`](./src/lib/scene/studio.ts) |
| `Television` | a television and all that its film does around it: its colours on the wall and on the floor, the shadows of what stands `before` it, and a light on those who watch |
| `ScreenLight`, `ScreenGlow` | the light of a small screen: on the keys of its laptop, and around it |
| [`components/things/`](./src/components/things) | what several scenes share: lamps, coloured air, a thread of light |

| Live scene | What happens in it |
| --- | --- |
| `DevicesScene` | the top of the home page: KROMA plays one film on four devices, and their light is the light of the film |
| `MergeScene` | seven app icons slide together and become the one of KROMA. `seven-apps.webp` holds their faces and, under each, its name |
| `HouseScene` | a dark model of a house, cut open: parcels of light leave the server and run through the walls to every screen. The reader turns the house. The light is baked, and [`room-light.ts`](./src/lib/house/room-light.ts) lets each cable and each screen go up and down on its own; [`ways.ts`](./src/lib/house/ways.ts) says where the cables run |
| `MoodScene` | two lamps that go down when the film starts, and up when the reader stops it |
| `ContinueScene` | a film that stops on a television and goes on, at the same second, on a phone |
| `ProfilesScene` | who watches at home, each with a film of their own |
| `DashboardScene` | the dashboard on a laptop, and a Kromie that reads it |
| `OfflineScene` | a film on a flight of KROMA Airlines, above the clouds at sunset |
| `TogetherScene` | the same film at the same second in two homes, and the thread between them |
| `JugglerScene` | a Kromie juggles the icons of the modules in the catalog, on the home page and at the top of the modules page |
| `MachinesScene` | the machines that KROMA runs on |
| `DeviceScene` | the download page: the device that the reader chose, alone on the floor. The light goes down, the next one takes the place, and the light is back. [`plan.ts`](./src/lib/download-stage/plan.ts) says what stands where, and its stills are `stage-<what>.webp`, on the colour of the page |

A screen is a lamp. On the wall and on the floor its light is the film itself, drawn small and
read out of focus, so the red side of a picture reddens its own side of the wall. A light of
three.js has one colour, so `useReelLight(film)` gives it the mean colour of the film at the
second it is at. [`reel-light.ts`](./src/lib/reel-light.ts) holds five of them for each second,
and `vivid` makes such a colour what the eye makes of it. When the reel changes, take them
again: `ffmpeg -vf fps=5,scale=32:18` gives the frames, and a colour is the mean of
one in linear light, written as sRGB.

A scene costs memory for each pixel of its canvas first, then for its pictures, and hardly
anything for its shapes. So a canvas has two pixels for one of the page at most and 3.4
million in all ([`sharpness.ts`](./src/lib/scene/sharpness.ts)), it shrinks to a few pixels off
the screen, and a picture is no larger than it is ever seen. Look at the memory of the
browser, in its task manager, before and after a change to a scene.

The cabin of the plane is drawn in Blender from where the reader is, and
[`cabin.ts`](./src/lib/offline/cabin.ts) lays that light on its real shapes, so it stays
right when the camera moves a little. What is outside is drawn live: the sky, and four banks
of clouds that go by at their own pace. The models, the baked light and the pictures of the
clouds are made by scripts that are kept in a repository of their own.

A Kromie also stands at the top of the other pages, and it is live. `<TopKromie plays="think" />`
starts as a picture, then fetches [`@kromatv/kromies`](../../packages/kromies/README.md) once
the page has hydrated. It looks at the pointer, and it is glad when someone comes to it. What
each part wears and does is in
[`live-kromie.component.tsx`](./src/components/kromies/live-kromie.component.tsx), and its
colour, which is also the light of the page, in
[`kromie-parts.ts`](./src/lib/kromie-parts.ts). The picture stays for a reader who asked for
less motion and for a browser without WebGL 2: it is the first instant of the live one, in
`src/assets/kromies/live/`, so take it again when the part changes. The legal pages stay
without a Kromie.

`PopcornKromie` is the one on the television of KROMA+, and it is drawn: an animated AVIF
of three seconds, made from the same model as the scenes, and the WebP of its first frame
for a reader who asked for less motion.

A still of the house taken from elsewhere needs the places in
[`at-rest.ts`](./src/lib/house/at-rest.ts) again, and a test says so.

### The films

The reel is five open films of the [Blender Studio](https://studio.blender.org/films/),
under CC BY: `Spring`, `Sprite Fright`, `Cosmos Laundromat`, `WING IT!` and
`Charge`. [`src/lib/reel.ts`](./src/lib/reel.ts) says when each one starts in
`public/reel/`. The end of the page names every film the page shows, with its
licence. The Worker sends the videos in the parts a browser asks for
([`src/server/parts.ts`](./src/server/parts.ts)): Safari plays no video without that,
and Cloudflare sends a static asset whole.

The same reel is there 960 and 1440 pixels wide. The top of the page takes the wide one, on a
computer; a screen that is a part of a scene takes the small one. The AV1 file is for a
browser without H.264. `preload` is `none`, so nothing is fetched before a scene plays it.

### The developer page

`/developers` shows six real modules, `Tonight` and five small ones, whose files are in
[`packages/cli/examples`](../../packages/cli/examples). The build reads them
([`vite/example.ts`](./vite/example.ts)) and colours them
([`vite/highlight.ts`](./vite/highlight.ts)), so no code is written twice. A line that is
no longer in an example fails a test.

- **Tonight, step by step** is [`src/lib/developers/lessons.ts`](./src/lib/developers/lessons.ts).
  A lesson shows excerpts of its files, and each of its notes names the first and the last
  line it is about. The note's text is the message with the same name.
- **The small modules** are [`src/lib/developers/small-modules.ts`](./src/lib/developers/small-modules.ts),
  in the same shape, with their files whole. To add one, put its folder in the examples,
  name it in `SMALL_FILES`
  ([`src/lib/developers/example-files.ts`](./src/lib/developers/example-files.ts)) and give
  it a picture taken on a running server, in `src/assets/developers/`.
- **What the `kroma` commands print** is [`src/lib/developers/outputs.ts`](./src/lib/developers/outputs.ts).
  Run them on the example again when the CLI changes its words.

Every line of an example has at most 72 characters, so it fits the window that shows it.
The page goes live from `main` at once, but its reader has the last SDK published on npm:
an example uses only what that SDK has.

## Add a page

Drop a file in `src/routes/` and it becomes a route by its path
(`src/routes/about.tsx` → `/about`). Give it a `head` that spreads `seo(...)` from
[`src/lib/seo.ts`](./src/lib/seo.ts) so it ships a complete title + Open Graph
card, and it will be picked up by the prerender crawl as long as something links
to it.

## Add a blog post

Create one `.mdx` file in [`content/blog/`](./content/blog) with a frontmatter
block. That's the whole workflow: it's discovered, prerendered, dated and
sorted automatically. Full details and the frontmatter fields are in the
[authoring guide](./content/blog/README.md).

## Setup guides

`/docs` renders the repository's own setup guides, the Markdown files in
[`docs/setup/`](../../docs/setup/README.md) that GitHub shows too, so the
guides have one source. French versions live in
[`content/docs/`](./content/docs) as `<slug>.fr.md`, and a page without one
falls back to English with a notice. The rules for writing them are in
[`docs/writing-docs.md`](../../docs/writing-docs.md).

Three remark plugins in [`vite/`](./vite) adapt a GitHub page to the site:

| Plugin | What it does |
| --- | --- |
| `doc-meta.ts` | lifts the `# Title` and the first paragraph into `title` and `description` exports, for the page header and the head tags |
| `doc-links.ts` | turns a link to another guide (`docker.md`) into its route (`/docs/docker`), and any other repository path into a GitHub URL |
| `alerts.ts` | renders GitHub's `> [!NOTE]` alerts as `aside.callout`, titled in the page's language |

Every guide is also published as Markdown for AI assistants, by
[`vite/llms.ts`](./vite/llms.ts): `/docs/docker.md` beside `/docs/docker`
(`/docs.md` for the index, `/fr/docs/docker.md` for a translation), with the
links between guides pointing at the Markdown of the other guide, and an
[`llms.txt`](https://llmstxt.org) index per language at `/llms.txt` and
`/fr/llms.txt`. The **Copy page** menu under a guide's title copies that
Markdown, copies a prompt that points an assistant at it, or opens the prompt
in Claude or ChatGPT. An assistant is a row of `DOC_CHATS` in
[`src/lib/doc-chats.ts`](./src/lib/doc-chats.ts).

The reading order and the sidebar sections are `DOC_SECTIONS` in
[`src/lib/docs.ts`](./src/lib/docs.ts). A new guide is a new file in
`docs/setup/`, a slug in that list and a `docs_nav_<slug>` label in both
message catalogs.

## Languages

i18n is [Paraglide JS](https://paraglidejs.com) (inlang). Strings never live in
components: the words are in `messages/<locale>.json`, and a component calls a
generated, typed function for the one it needs.

```
messages/
  en.json      the base locale
  fr.json      the same keys, in French, and one file per language
  fr.lock      what each translation was made from
project.inlang/settings.json    the locale list
```

```tsx
import { m } from '#site/paraglide/messages';

<Title>{m.home_modules_title()}</Title>
```

Paraglide compiles those JSON files into one tree-shakeable module per message
(`src/paraglide/`, generated and git-ignored), so a page only ships the strings it
actually renders, and `tsc` knows every key.

**Routes are not localized. URLs are.** The router carries a `rewrite` pair
(`deLocalizeUrl` in, `localizeUrl` out), so `/download` is declared once and
`/fr/download` resolves to it while every href the router generates keeps the
reader's language. There is no `routes/fr/` mirror to maintain.

The locale comes from the URL and nothing else (`strategy: ['url']`): no cookie,
no `Accept-Language`. That is a requirement, not a preference: the site is
prerendered to static files, so a page must be one language per URL or the HTML on
the CDN would contradict the address that served it.

### Adding a language

1. Add its code to `locales` in [`project.inlang/settings.json`](./project.inlang/settings.json),
   its prefix to `urlPatterns` in [`vite.config.ts`](./vite.config.ts), and a name
   to `localeNames` / `localeShort` in [`src/lib/i18n.ts`](./src/lib/i18n.ts).
2. Copy `messages/en.json` to `messages/<locale>.json` and translate the values.
3. Write its words for each card in [`src/lib/share-cards.ts`](./src/lib/share-cards.ts);
   the next `bun run build` draws them.

The routes, the `/xx/*` URLs, the switcher, the `hreflang` set and the per-locale
prerender all follow. No component changes.

> Paraglide falls back to the base locale for a key a translation is missing, so a
> forgotten string ships as English rather than as an error. Check parity by
> diffing the two key sets before you publish.

### Rich text in a message

Messages are plain strings, so markup travels as three markers, parsed by
[`src/lib/rich.ts`](./src/lib/rich.ts) and rendered by `<Rich>`:

| Marker | Renders as |
| --- | --- |
| `[link]` | a link to where the caller says, with `<Rich to="/docs">`. An `https://` address opens in a page of its own |
| `` `mono` `` | inline code: a command, a codec, an env var |
| `*bright*` | full-strength text, for an OS or product name |

A sentence with a link in it therefore stays ONE translatable sentence, instead of
three fragments that only reassemble in English word order.

### Long-form and blog content

Prose is not a message catalog's job. The privacy policy is MDX per locale in
[`content/legal/`](./content/legal), and blog posts are MDX per locale in
[`content/blog/`](./content/blog) (`my-post.fr.mdx` beside `my-post.mdx`, same
slug). Either falls back to the base-locale file when a translation is missing, so
a reader gets the page rather than a 404. See the
[authoring guide](./content/blog/README.md).

## Social cards

`ogPlugin()` draws one picture per page and language during the build, from a TSX
component ([`vite/og-card.component.tsx`](./vite/og-card.component.tsx)) with
[Takumi](https://github.com/kane50613/takumi) (`takumi-js`), a Rust renderer that
goes from JSX to JPEG in one step. They are served at `/cards/<page>.jpg` and
`/cards/<page>.fr.jpg`. No browser and no network: the brand faces are read from
`@kromatv/ui`'s own font files, and the lockup from its drawing, so a card cannot
drift from the design.

The scene behind the words is `vite/cards/<page>.jpg`, a picture without any text.
The words are in [`src/lib/share-cards.ts`](./src/lib/share-cards.ts), and the list
of pages is `shareCards` in `@kromatv/site-meta`, which the other KROMA sites read
to name their own card. Keep a card under 600 KB: some chat apps drop a heavier one.

A card is an image, so it cannot be translated at request time. One per language is
the only way a link shared in French previews in French.

## Deploy

The site is static assets plus a worker for `/api/*`
([`wrangler.jsonc`](./wrangler.jsonc)), served at `kroma.tv` + `www.kroma.tv` (the
demo lives at `demo.kroma.tv`, see `apps/demo`). It requires the
`kroma.tv` zone on the Cloudflare account, and `wrangler` provisions the custom
domains on deploy.

```bash
bun run --filter '@kromatv/site' deploy
# or, if dist/ is already built:
bun run ci kept-files apps/www
cd apps/www && bunx wrangler deploy -c dist/server/wrangler.json
```

The `-c` is load-bearing: the build rewrites the config to `dist/server/` with
`main` pointed at the built worker, so a bare `wrangler deploy` would ship the
unbuilt `worker.ts`.

### While a new version goes out

Cloudflare takes up to a minute to move all its servers to a new version, and a server
only has the files of its own. A page of one version then asks for its scripts at a
server that has the other, and a tab left open asks for files that no server has any more.

`bun run ci kept-files` copies the hashed files of a build to a KV namespace,
`KEPT_FILES`, before the deploy. A file stays there for one to two days after the last
build that had it. The Worker answers from it when a file under `/assets/` is not in its own
version ([`kept-files.ts`](../../packages/site-kit/src/kept-files.ts)). A file that is in
neither gets a 404 with `no-store`: `public/_headers` lets a browser keep `/assets/*` for
a year, and Cloudflare would put that on a 404 too.

A page whose script still fails to load shows
[`broken-page.component.tsx`](./src/components/broken-page.component.tsx), with a button
to load it again.

## Layout

```
apps/www/
├─ content/blog/       the blog, one .mdx per post + .<lang>.mdx translations
├─ content/docs/       the French setup guides; the English ones are docs/setup
├─ content/legal/      the privacy policy, as MDX per locale
├─ messages/           the Paraglide catalogs, one .json per locale
├─ vite/               the build's own plugins: og (Takumi, JSX -> PNG), mdx,
│                      modules, releases, published, stores (is KROMA public on
│                      Google Play), example, highlight, fetch-body,
│                      reading-time, llms
├─ public/             static assets served as-is (favicon, reel, og image, robots)
├─ src/
│  ├─ components/      site chrome + per-page section components (Tailwind v4)
│  ├─ lib/
│  │  ├─ beams/        the light of the KROMA intro, as a WebGL shader
│  │  ├─ developers/   what the developer page shows: excerpts, printouts,
│  │  │                the playground's rules
│  │  ├─ i18n.ts       the app-shaped adapter over Paraglide's runtime
│  │  ├─ rich.ts       the [link]/`mono`/*bright* marker parser
│  │  ├─ legal.ts      resolves content/legal into a per-locale component
│  │  ├─ blog.ts       resolves content/blog into typed posts
│  │  └─ seo.ts        the <head> helper (title, canonical, OG, hreflang)
│  │                   (the domain, addresses and nav are @kromatv/site-meta's)
│  ├─ routes/          file-based routes (home, download, docs, blog, modules,
│  │                   developers, privacy, support, 404)
│  ├─ server/          what the worker answers under /api/*
│  ├─ router.tsx       the router the prerender and the worker share
│  └─ styles.css       imports @kromatv/ui/css + site-only @utility/@theme
├─ worker.ts           the worker entry: /api/*, /tv.apk, films, kept files,
│                       lost pages
├─ vite.config.ts      TanStack Start (static prerender) + MDX pipeline
└─ wrangler.jsonc      static assets + the /api/* worker (kroma.tv)
```
