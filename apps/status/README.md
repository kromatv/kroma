# @kromatv/status

[status.kroma.tv](https://status.kroma.tv): whether each KROMA service works
right now, and how it did over the last ninety days, in ten languages. Nobody
writes on it.

The page is static. In the reader's browser it reads two feeds every minute,
lays them over each other and draws the result. What asks the services and keeps
the history is [`packages/status-watch`](../../packages/status-watch/README.md),
which also says what counts as down.

## Where it runs

On GitHub Pages, because the services it reports on run on Cloudflare and on
KROMA's own server. [`status.yml`](../../.github/workflows/status.yml) publishes
it on every change on `main`. The repository's Pages settings hold the custom
domain, and `status.kroma.tv` is a CNAME to `kromatv.github.io` that Cloudflare
does not proxy.

## How it reads the feeds

| File | What it decides |
|---|---|
| `src/lib/read-feeds.ts` | Reads both feeds. One that does not answer is replaced by its last answer, which ages. |
| `src/lib/picture.ts` | Which watcher is believed for each service. A feed whose last look is five minutes old says nothing about now. |
| `src/lib/outages.ts` | Services that went down within three minutes of each other are one outage. |
| `src/lib/days.ts` | The ninety days, on the reader's own calendar, and the share of the watched time a service was there. |

A day's bar is green, with coral from below for an outage: a third of the height
under ten minutes, two thirds under an hour, all of it from an hour on. The
height and the gap say it without the colour. A day nobody watched is dim, never
green.

## Working on it

```bash
bun run dev:status     # http://localhost:3500, with the real feeds
bun run build:status   # apps/status/dist
```

The words are in `src/locales`, one flat file per language, English first. Add a
message to every one of them, then run `bun run i18n sync`.

The Kromies and the beams behind them are stills of the site's live 3D ones, one
of each per state (`src/assets`): a page that opens when everything else is down
loads no 3D engine.
