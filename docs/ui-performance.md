# UI performance

`bun run perf:ui` says what each component of the kit costs, and what a branch
changed. It builds the kit for production, mounts every story as its page opens
it, and reports two times for each component:

- **Appears**: from the first line React runs for it to the page laid out.
- **Renders again**: the same tree drawn once more with nothing changed, which
  is what a parent's update costs.

```bash
bun run perf:ui                                # the 15 costliest, on each screen
bun run perf:ui --against main                 # what this branch changed
bun run perf:ui --only card,row --on tv        # some components, on one screen
bun run perf:ui > report.md                    # keep the report
```

A run takes about 15 seconds. Five are made on each screen and the middle one
counts, so a report on the three screens takes four minutes, and seven with
`--against`, which measures two builds. The other commit is checked out apart,
in the computer's temporary folder, and the runs of the two builds alternate.

A computer changes speed from one second to the next, so every measurement is
counted against a fixed piece of work timed beside it
(`src/bench/yardstick.ts`), then written in milliseconds at the best speed seen.
Two reports on the same build give totals within 3% of each other. A component
is listed as moved when all its runs in one build are quicker than all its runs
in the other. Chance does that about once in a hundred components, so measure a
short list again, with `--only`, before you act on it.

## Where it runs

| `--on` | What |
| --- | --- |
| `desktop` | A 1440x900 window of Chromium |
| `phone` | A 390x844 window. The times are four times this computer's, as a phone would take |
| `tv` | A 1920x1080 window. The times are six times this computer's |
| `browser` | The browser of any device on the network: open the address the command prints, on an iPhone, a Samsung television, or anything else |
| `android` | The KROMA Kit app on the phone or television `adb` is connected to |

The first three run without `--on`. `CHROMIUM_PATH` names a Chromium to use in
place of Playwright's.

The web screens and the browsers run react-native-web, as the web client and
the Samsung, LG and desktop shells do. The Android app runs Hermes and React
Native's own views, as the phone and Android TV apps do. Install it once, as a
release build, and measure it as often as needed:

```bash
bun run --filter '@kromatv/kit' android --variant release
bun run perf:ui --on android --json > before.json
# change something, install again
bun run perf:ui --on android --against before.json
```

An installed app has no other build beside it, so it is compared with a file
of what `--json` printed. Compare a device only with itself.

## The build and the dev server

`bun run perf:build` times what a developer waits for, on the web client: its
production build and what it weighs, the first page of the dev server from a
clean start, a reload, and three saves with the page open: a style of the kit, a
style of a screen and a colour.

```bash
bun run perf:build                             # this branch, about three minutes
bun run perf:build --against main              # what this branch changed
```

The three saves need the sign-in form, so a server: `bun run server`, or the
address of another one in `KROMA_SERVER_URL`.

The time of a save runs from the file written to the page showing the new value,
and the report says which saves reload the page. The three files are put back as
they were, also when the command is stopped.

Every import of a dev page is a request, so a page loads what it names and no
more: an import from `@kromatv/ui/kit`, or from any file that only passes on what
others export, is sent to the file that declares the name
(`packages/bundler/src/direct-imports/`). A file that does anything else beside
passing names on is loaded as it is written.

## How the web client starts

A phone takes about half a second to run the script the web client starts from.
Run in one go, nothing answers meanwhile. So:

- The page every address starts from holds the logo and the colours it needs, and
  is drawn before the style sheet and the fonts arrive. Only the script waits for
  that sheet.
- The build cuts the script into parts (`packages/bundler/src/boot-parts/`): the
  installed packages first, then the client. The page imports them one at a time
  and lets a frame or a press through between two. What a part costs is guessed
  from the calls its modules make as they load and from their length.
- A small script inside the page, `clients/web/src/open-ahead.ts`, says what the
  page asks the server for and in which order. The build writes the names of the
  files into it (`PAGE_FILES`).
- For somebody signed in, it opens the session and asks for the client at once,
  then for the words of the reader's language and, at `/`, the code of the home.
  When the session answers, it asks for what the home draws
  (`clients/web/src/shared/lib/catalog/home-asks.ts`), or on a page of the console
  for all that page asked last time. The client finds those
  answers waiting instead of asking for one after the other: with 200 ms for a round
  trip to the server, the titles of a first visit show 1.3 s after it starts instead
  of 1.95. The build finds the files of a page from the modules of its routes
  (`ahead.pages` in `clients/web/vite.config.ts`), the layout included, or its words
  come late and hold the page.
- Somebody signed in opens on the page as this browser last saw it, in the time
  the document takes to land. A second and a half after a page opens, its markup in
  view is kept in the browser with the rules it is drawn by
  (`clients/web/src/shared/lib/look/keep-look.ts`). On the next visit
  `show-look.ts` puts it in the place of the logo, in a shadow root so that its
  rules and those of the app never meet, and takes it away once the app has drawn
  the same links, a second after its first draw at the latest. A link pressed
  meanwhile is opened by the app. A look is shown only to the account it was drawn
  for, with the style sheet, the width and the language it was drawn with. Twelve
  pages are kept, and signing out forgets them all.
- For a visitor with no account it asks for a picture first, under a number it
  draws, and shows it behind the logo exactly where the sign-in page will have it.
  The list of covers, asked for under the same number (`/api/splash?draw=`),
  starts with that picture, so the page never waits for the list to know which
  picture to load. The answers wait in the page until the client asks for them, for
  twenty seconds (`clients/web/src/shared/lib/connection/answers-ahead.ts`).
- The server writes a copy of that picture, 160 pixels wide and about 3 KB, into
  the page itself (`server/src/api/opening.rs`), in the empty
  `<meta name="opening">` the build leaves for it. The page draws it with the logo
  and replaces it by the picture when that one lands. The tag also holds the number
  the copy was drawn under, so both show the same film. The copy is made behind the
  answer to the page before, at most every ten seconds, so no visitor waits for
  one, and the first page after a start has none.
- The files of the sign-in page are asked for when the document has loaded, eight
  in one task: asking for one takes a phone about two milliseconds.
- `clients/web/src/client.tsx` makes the router, asks for the sign-in page and
  takes over the document in tasks of their own, and the routes are drawn once
  the document is taken over.
- A visitor with no account on this device goes to the sign-in page before the
  router loads anything else (`clients/web/src/app/sign-in-ahead.ts`).

A task over 50 ms on a phone is what Lighthouse counts against the page as Total
Blocking Time. Measure a built client behind HTTP/2, as a server on the internet
is: over HTTP/1.1 the parts wait for one another.

```bash
npx lighthouse https://your.server/ --only-categories=performance --view
npx lighthouse https://your.server/ --only-categories=performance --preset=desktop --view
```

Two runs on one build can be five points apart, so read the middle one of five.

The speed index is what the sign-in page has the least room in. It falls with
the time the picture lands, so nothing may be asked for before it. The small copy
counts for most of it: with 300 ms for a round trip to the server it takes about
0.4 s off the speed index of a desktop and 0.6 s off that of a phone.

Lighthouse takes the median time to a first byte, over every file of the page, as
the server's own delay. Many small files asked for while larger ones fill the line
wait behind them, raise that median, and with it the first paint it reports. That
is why the files of the sign-in page wait for the document to load.

Three things a browser does to that page:

- Chrome holds the first paint a tenth of a second for a font preloaded in the
  head, so the build moves those lines to the body.
- An `Image` made by a script is asked for once that script ends. A
  `<link rel="preload">` put in the page is asked for at once.
- The encoding has to stand in the first kilobyte, so the script comes after it.

## What opens without a wait

- React holds what comes out of a loading state until 300 ms after the last
  loading state was drawn. The web build takes that out
  (`packages/bundler/src/reveal-at-once.ts`), so a dialog or a module's page shows
  as soon as its code and its data are there. A React that holds it another way
  fails the build.
- Three seconds after the first page, the web client fetches the code of every page
  a reader opens, with its words, and of the player
  (`clients/web/src/app/use-pages-at-hand.hook.ts`), then of the module pages the
  menu links to, with everything a module reads from the host
  (`clients/web/src/modules/module-code-at-hand.component.tsx`). The code of the
  console's own pages comes three seconds after the console first opens.
- A page of the console often asks for one thing, then for another once the first
  is there. The browser keeps the addresses each page asked for in its first two
  and a half seconds (`clients/web/src/shared/lib/connection/kept-asks.ts`), never
  the answers. The next time somebody points at a link to it, all of them are asked
  for at once (`page-asks.ts` beside it), so the page waits for one round trip. An
  answer is handed out once, within five seconds, and any write drops them all.
- Pointing at Films or Series also sorts and filters their titles, tallies the genres
  and the languages, and picks the artwork behind the heading
  (`clients/web/src/features/catalog/browse/browse-ahead.ts`). Each is worked out
  once for a list and kept as long as the list is.
- Pointing at a title asks for all its page needs at once. What TMDB knows of a show
  is asked for by the TMDB id the list already holds
  (`clients/web/src/shared/lib/catalog/show-bundle.ts`), and again when the show
  itself names another. Then come the pictures at the top of the page
  (`clients/web/src/features/catalog/detail/hero/hero-art.ts`). Pointing at another
  title stops those still on their way.
- Pointing at Search asks for what is trending, and at My requests for the requests.
- A poster grid draws the rows in view first, then those around them a row a frame,
  and what is laid across it once the reader comes near. A band keeps the height it
  was drawn at for as long as the tab is open, so that going back finds the page as
  long as it was. My List and the films of an actor are the same grid: `under` is the
  height it keeps below each poster for the caption.
- A picture that was not there yet fades in over 200 ms, and one that was is drawn at
  once.
- Search asks the library 40 ms after a letter and the provider 150 ms after the
  last one, and shows the first without waiting for the second.
- A page whose data is not there after 150 ms shows its outline, and takes its place
  the moment the data lands: the router holds no outline for a minimum time
  (`defaultPendingMinMs` in `clients/web/src/router.tsx`).
- The modules start from the list this browser kept of the last visit. When the
  server lists others, those are loaded and the gone ones leave.
- The service worker hands out the page it kept when the server has not answered
  within 50 ms.
  It forgets that page only for a server that answers: one that is restarting, or
  that a network blocks, leaves it in place. With nothing kept and no answer, it
  sends the browser to the same address with `direct=1`, which it leaves alone, so
  the browser shows its own error or the page of the network that blocks it.

## A tab left open during an update

An update of the server replaces the files of the web client, whose names carry a
hash of what they hold. A tab still open runs the build before, and asks for parts
of it that it had not loaded yet.

- The server keeps the files of the builds it served under `<data>/web-builds/`,
  a minute after it starts (`services::web_builds`), and answers with those when
  the current build has no file of that name. A build goes a week after it was
  replaced, and at most twenty earlier ones stay. A file that two builds share is
  on the disk once. A file that is missing is never answered with "keep this for a
  year": a browser would not ask for it again once it is there.
- A tab that nobody looks at asks the server for its build after a minute, then
  every ten minutes, and starts again on the new one
  (`clients/web/src/shared/lib/device/newest-when-away.ts`). It stays as it is
  while something plays, a dialog is open, a field was written in since the page
  opened, or changes are not saved.
- A part that is missing all the same starts the app again on the page that was
  asked for, once the server answers (`start-again.ts` beside it). The part of a
  module's page does so too, since a module's update replaces its files. A part
  fetched ahead of its use changes nothing. Such a start reads nothing this browser
  kept, and does not happen twice in a minute on the same build: the error page
  then says what is wrong.
- While the server is away, a page that cannot be drawn shows that it loads, says
  after four seconds that no server answered, and is drawn by itself once the
  server is back (`clients/web/src/features/errors/error-page.component.tsx`).

## What the phone app opens without a wait

- A module of the app runs when something it exports is first used, not at start
  (`loadsWhenFirstUsed` in `clients/expo-build/metro-workspace.ts`, for the native
  television app too), and the client builds the reads of a domain when they are
  first asked for. A module that has to run at start is imported for that alone,
  as `clients/mobile/src/main.ts` does with `import './lib/plain-schemas'`.
- A profile this phone remembers opens on what the phone kept of it, while its
  server signs it in (`openKept` in
  `clients/mobile/src/lib/session/enter-session.hook.ts`). Every read waits for
  that one sign-in, also after an hour away, instead of being refused and asked
  again. A server that refuses the credential closes the session and says so on
  the sign-in page.
- The first start of another build of the app reads what the phone kept again, as
  that build reads an answer of the server (`rereadQueries` in
  `packages/client/src/query/reread-queries.ts`). A field added since has its
  default, and an answer that no longer fits is asked again. The other starts skip
  it.
- A film or a series is drawn from its card, then from its own read
  (`clients/mobile/src/lib/offline/kept-title.hook.ts`). Play, My list and
  Download answer at once: a press that needs what only the server knows waits for
  it.
- Search shows what matches among the titles the phone holds at each letter, then
  puts the server's answer in its place.
- The title being looked at, the first one of Continue watching once Home is at
  rest, and a title opened from elsewhere are got ready on the server ahead of the
  player (`clients/mobile/src/player/ahead`). One it got ready within two minutes
  opens without asking twice.
- The opening film plays whole, with its sound, once a day. The other starts show
  its last second and a half (`packages/ui/src/lib/brand/intro/whole-film.hook.ts`
  holds how often).

## Which tool answers what

| Question | Command |
| --- | --- |
| Which component is slow, and did this branch help? | `bun run perf:ui` |
| How long do the build, the first page and a save take? | `bun run perf:build` |
| What does one press rebuild for nothing? | `bun run kit:perf` |
| Which elements paint nothing? | `bun run kit:dom` |
| What is allocated in every row of a list? | `bun run kit:fanout` |
| Which `useMemo` does the compiler make useless? | `bun run kit:memo` |
| Which files hold a known mistake? | `bun run perf:scan` |
| How does the television app feel under the remote? | `bun clients/tv-build/perf-bench.ts` |
| Where does that time go? | `bun clients/tv-build/perf-profile.ts` |

[The kit audit](../packages/ui/audit/README.md) says what each of the `kit:`
commands reads.

## How it is built

The page is `apps/kit/src/bench/`: `KitBench` mounts the stories and times them,
the same way in a browser and in the app. The command is
`apps/kit/scripts/bench/`: it builds the page, serves it, opens it on each
surface and compares what comes back.
