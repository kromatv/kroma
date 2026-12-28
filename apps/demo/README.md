# @kromatv/demo

[demo.kroma.tv](https://demo.kroma.tv): the TV app, the web app and the admin of
KROMA, for anyone, with no account. Each visitor gets a KROMA server of their
own, started for them and destroyed after them, so they can change what they
like and nobody else sees it.

## How a visit goes

1. The first page shows three doors: TV, Web and Admin. Nothing runs yet.
2. A door asks the Worker for a server. The Worker starts a Cloudflare Container
   from the image, signs the visitor in as its owner, and gives their browser a
   signed cookie that leads back to it.
3. The page shows the app in a frame, under a bar that switches between the
   three. The address stays that of the app, so `/admin/users` can be sent to
   somebody, who gets a server of their own on that page.
4. The server is destroyed 15 minutes after the visitor last did something, 2
   minutes after they close the page, or 3 hours after it started.

The server is the released image of KROMA, unchanged, with a few films under a
free licence and a filled data folder. The web app and the admin are the ones it
serves. The TV app is `clients/tv-web`, built under `/tv/`.

| Path | What |
|---|---|
| `src/` | The page around the apps: the doors, the bar, the frame |
| `worker/door.ts` | What answers each request: a file, the visitor's server, or a refusal |
| `worker/gate.ts` | What never reaches a server |
| `worker/copy.ts` | One visitor's server, from its start to its end |
| `worker/catalogue.ts` | The list of KROMA's modules, the one thing a server reads outside |
| `worker/keeper.ts` | What all of them cost, and who may still start one |
| `server/` | The image of the server |

## What keeps it safe

- A server runs in a virtual machine of its own at Cloudflare. All it can read on
  the internet is the list of KROMA's modules, and it holds no key or account of
  ours.
- The Worker lets through short JSON and nothing else, so no picture, backup or
  module can be uploaded.
- What installs a program, restarts the server, sends mail, or asks another
  service is refused by the Worker. The pages are there, their buttons answer
  that this is closed in the demo.
- No server says its own address, so an app never looks for it on the visitor's
  network.
- A cookie is signed, so nobody can write another visitor's.
- No other site can put the demo in a frame.

## What it may cost

`LIMITS` in `wrangler.jsonc` is in millionths of a dollar: 5 dollars a month, 1
dollar a day, 20 servers at once and 4 for one address. Every server says each
minute how long it ran, what its processor did and what it sent, and the Worker
counts that at Cloudflare's prices. Of what the plan includes it takes off only
the first 250 GB sent in a month, half of the smallest amount, so the real bill
is always the smaller one. Once a limit is reached the servers stop and visitors
get the shared server at `WATCH_SERVER`, where films can be watched and nothing
changed, until the next day or month.

That server stands behind the Worker, at the same address: the Worker is on a
route of demo.kroma.tv, whose DNS record leads to the shared server. An app that
is given demo.kroma.tv as its server, such as `bun run simulate:tizen`, never
came in through the page and talks to the shared server too. A redirect rule of
the zone sends http to https, which the cookie needs.

## Working on it

```bash
cd apps/demo
server/build.sh IMAGE       # makes the server, once: needs Docker
echo "VISITOR_KEY=anything" > .dev.vars
bun run dev                 # http://localhost:8787
```

`IMAGE` holds the films as `/films/movies` and `/films/shows`. Without it the
script takes the one in KROMA's registry at Cloudflare, for those who can sign in
to it.

The words of the page are in `src/locales`, one flat file per language, English
first. Add a message to every one of them, then run `bun run i18n sync`.

## Putting it online

`demo.yml` does it on main, and a page alone never touches the server. To make
the server again from the last stable release, run that workflow by hand with
`server` ticked. `deploy.yml` asks for it after each release.

`VISITOR_KEY`, the secret that signs the cookies, is set once with
`wrangler secret put VISITOR_KEY`. Changing it sends every visitor back to the
doors.
