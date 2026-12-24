# @kromatv/web

> Part of the [KROMA](../../README.md) monorepo: the desktop browser client.

KROMA desktop/browser client. Vite + React + TypeScript, composed from `@kromatv/ui`
(design system) and `@kromatv/core` (API client, HEVC capability detection, direct-play).

## Develop

```bash
# from the repo root
bun install
bun run server          # start the Rust media server on :4040 (separate terminal)
bun run dev:web         # Vite dev server on http://localhost:3000
```

The client auto-targets `http://<host>:4040`. Point it elsewhere with
`VITE_KROMA_SERVER` (see `.env.example`) or the in-app connection screen.

## Build

```bash
bun run build:web       # vite build + precompress → clients/web/dist/client
```

## The next visit

On `https` (and on `localhost`) a built client registers `sw.js`, which keeps the
app's document and the files it names in the browser. The next visit asks the
server for the document and gives it 150 ms: a server that is far away, slow or
restarting gets the kept one instead, and its own answer, when it comes, is what
the visit after that starts from. A button that means "the build the server has
now", such as the one of the update screen, goes through `startNewest`, which
forgets the kept one first. Over plain `http` there is no service worker, and
every visit starts from the server.

## Playback

Playback is direct-play: the `<video>` element streams the original file from
`/api/items/:id/stream` (HTTP range) and the browser decodes it. HEVC plays
directly on Safari and on Chromium builds with hardware HEVC; the sidebar shows
this device's decode capabilities, and each title reports whether direct-play is
supported before you hit Lecture.
