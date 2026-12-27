# @kromatv/status-watch

What [status.kroma.tv](https://status.kroma.tv) knows. Two watchers ask every
KROMA service how it is, every minute, and each keeps ninety days of what it
found. The page itself is [`apps/status`](../../apps/status): it reads both and
draws them.

## Why two

A watcher that stands on the same ground as what it watches goes down with it,
and then says nothing. So each stands on the ground of the other's services:

| Watcher | Runs on | Believed about | Serves |
|---|---|---|---|
| `edge` | a Cloudflare Worker with a D1 database | the relay, the downloads on GitHub, the TV demo | `https://status-edge.kroma.tv/feed.json` |
| `host` | a small program on a server of its own | everything on Cloudflare: the site, the licence service, the module catalog, push, mail, links to the app, packages | `https://status-host.kroma.tv/feed.json` |

Both ask about everything. The page believes the one that stands elsewhere
(`outside` in [`src/services.ts`](src/services.ts)), and falls back on the other
for the minutes the first was not looking. The page is served by GitHub Pages, so
it opens when Cloudflare or the server is down.

The three still share one thing: the names under `kroma.tv` are answered by
Cloudflare's DNS. If that goes, so does the way to the page.

## What counts as down

- A service has ten seconds to give the right answer, then a second try three
  seconds later. The right answer has a shape (`src/answers.ts`), so an error
  page served with a 200 does not pass.
- Each round comes over new connections, as a visitor does. One left open from the
  round before would hide a name or a certificate that stopped working.
- One failed round is a doubt. The second in a row opens an incident, dated from
  the first. The first good round ends it. A failure within five minutes of the
  end is the same incident going on.
- When nothing at all answers, the watcher is the one cut off. It records
  nothing, and the page says that nobody was looking.

The relay is asked for a name nobody holds, `nobody.relay.kroma.direct`, and has
to refuse it with one TLS alert. That needs no pass, reaches no server and shows
nothing about who uses the relay. `relay.kroma.direct` has to point at every
relay in service. A relay that takes no connection is `unreached`, which points at
the machine or the way there. One that takes it and says nothing is `silent`,
which points at the relay.

A Worker's sockets leave Cloudflare from addresses of their own, from wherever its
clock runs that minute, and some of those have no way to the relay's machine: about
one round in five never arrived there on 23 December 2026. So the second try to a
relay that is `unreached` goes by `fetch`, over Cloudflare's usual way out. The relay
refuses that name as well, which Cloudflare reports as error
[525](https://developers.cloudflare.com/support/troubleshooting/http-status-codes/cloudflare-5xx-errors/error-525/).

A feed holds service ids and times, and nothing else: no address, no error text,
no customer.

## Adding a service

Add it to `SERVICES` with its probe and its `outside` watcher, add its name and
what stops without it to every language of `apps/status`, then deploy both
watchers. Its history starts that minute.

## Deploying

The Worker, from anywhere in the repository, migrations first:

```bash
bun run --filter '@kromatv/status-watch' migrate
bun run --filter '@kromatv/status-watch' deploy
```

The program for the server is one file with its runtime inside:

```bash
bun run --filter '@kromatv/status-watch' compile    # dist/kroma-status-watch
```

Copy it to `/usr/local/bin/`, and
[`host/kroma-status-watch.service`](host/kroma-status-watch.service) to
`/etc/systemd/system/`, then `systemctl enable --now kroma-status-watch`. It
listens on `127.0.0.1:14051`, or where `KROMA_STATUS_HOST` and
`KROMA_STATUS_PORT` say: a web server in a container reaches the machine by the
address of its Docker network. That web server answers for
`status-host.kroma.tv`. The program keeps its ninety days in
`/var/lib/private/kroma-status-watch/feed.json`: take that file along when the
server changes.
