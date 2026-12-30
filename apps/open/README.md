# @kromatv/open

[open.kroma.tv](https://open.kroma.tv): the address of every link that opens in
the KROMA app, and the page a reader sees when the app is not there to take it.

## Why the links go through here

iOS and Android open an app for a web address only when the app named that
domain in its build and the domain names the app back. Every KROMA server has a
domain of its own, chosen after the app was built, so a direct link to a server
always opens the browser. A link on this one domain can lead to any server:

```
https://open.kroma.tv/#/8uuIlqRQ5bxUnAS2ru
                        └ the page on the server, packed
https://open.kroma.tv/#films.example.com/movies/42
                       └ the same, written out
```

A browser never sends what follows the `#`, so neither KROMA nor Cloudflare
learns which server a link leads to, and nothing about a link is kept anywhere.
`https://` is left out, and a server without encryption keeps its `http://`.
`appLink` and `pageBehind` in
[`packages/site-meta`](../../packages/site-meta/src/app-link.ts) write and read
these links.

## How a page is packed

[`packed-page.ts`](../../packages/site-meta/src/packed-page.ts) turns any address
into letters and digits, by a table of how often each character, word and domain
ending is met in the address of a KROMA page. An id of 16 hexadecimal digits
takes about 11 letters. The link to a film goes from 64 to 51 characters, the one
to an invitation from 117 to 86.

- **It is not a secret.** Anyone who has the link can open it, and read the
  address in it with the same code. Nothing may rely on it being unreadable: an
  invitation is safe because its key cannot be guessed.
- **A link is a stranger's word.** What comes out of one goes through the same
  checks as an address written out. More than 2000 letters are refused before
  they are read, and most links that were cut or mistyped are too.
- **The table never changes.** Links already sent are read with it. A better
  table needs another mark in place of the `/`, and the old one stays.
- A page that is too long, or that holds a character no address has, is written
  out. So is the page of a link in an e-mail, whose reader should see the server
  before pressing.

The page runs no script but its own. `public/_headers` refuses every other one,
and its `no-transform` stops Cloudflare from adding its statistics to the page.

## What a reader sees

| Where | What happens |
|---|---|
| A phone or a tablet with the app | The app opens on the page, and this page is never loaded |
| A phone or a tablet without it | The app, where to get it, or the browser |
| A computer | One button to the server's page |

Anyone can write a link to a server of their own, so the page always names the
server and waits for a press. It remembers the servers a reader went to, in that
browser only, and goes straight there the next time.

## The two files the app needs

They are in `public/.well-known`, served as JSON and never through a redirect.

- `apple-app-site-association` names the app by its team and bundle id. Apple's
  servers keep a copy, so a change can take a day to reach a phone.
- `assetlinks.json` names every key the Android app is signed with: ours, for the
  APK on GitHub, and Google's, for the app from Google Play. `bun run ci
  play-store app-links` fails when a key of Google's is missing.

## While a new version goes out

Cloudflare moves its servers to a new version one after the other, and each has
the files of its own version only. The page of one version can then ask for its
script at a server that has the other, and without it the page stays empty.

`bun run ci kept-files` copies the files of a build to a KV namespace,
`KEPT_FILES`, before the deploy, and the Worker (`worker.ts`) answers from it. A
file stays there for 30 to 60 days after the last build that had it, because the
version online must still be there when the next one goes out. What is in neither
gets a 404 that no browser keeps. The code is shared by the sites:
[`kept-files.ts`](../../packages/site-kit/src/kept-files.ts).

## Working on it

```bash
bun run dev:open      # http://localhost:3600/#films.example.com/join?invite=x
bun run build:open    # apps/open/dist
bun run deploy:open   # what open.yml does on main
```

The words are in `src/locales`, one flat file per language, English first. Add a
message to every one of them, then run `bun run i18n sync`.
