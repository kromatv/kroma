# KROMA+

KROMA+ is a licence for KROMA's hosted relay, paid by the year or by the month. The
relay reaches a server that cannot be reached directly from outside. Everything in the server, the direct
connection included, stays free and stays open source. When a licence arrives, the server also
turns the [direct connection](direct-connection.md#the-public-address) on, unless the owner said no:
apps then go straight to it where the router allows it, and through the relay everywhere else.

The server is AGPL, so a check inside it could be removed by anyone. Nothing in
the server decides whether a licence is valid. The relay does, because the relay
is what is being sold.

This page is the contract between the three programs involved:

| Program | Where | Holds |
| --- | --- | --- |
| The server | the owner's machine | its own Ed25519 key, and the pass it was last given |
| The licence service | `plus.kroma.tv` | licences, the public key of the server each one is for, the bytes a day each one used |
| The relay | rented machines | the public keys it accepts passes from, its own Ed25519 key |

`server/crates/kroma-pass` is the server's and the relay's half of what follows.
`vectors.json` beside it holds the licence service to the same bytes.

## What nobody learns

- The relay learns a random licence id, the server's public key, addresses and
  byte counts. It never learns an account, a title or a person's name, and the
  traffic itself is TLS that ends in the server, which it has no key for
  ([cryptography](cryptography.md#relays)).
- The licence service learns how many bytes a day went through the relay. It
  never learns how many people are behind them, who they are or the address
  anybody connects from, because a relay's report has no field for any of it. It
  limits how often one address may call it, and stores no address.
  Of a server's name it keeps the account at Let's Encrypt the server made for
  itself, which says nothing about the person, and the name its owner chose and the domain
  they attached, which anybody can read in the DNS. It looks a domain up at
  Cloudflare's resolver. Of where a server is, it keeps the place its relays are in, one
  of a handful in the world, and how many milliseconds away the server measured each.
- The payment provider holds the buyer's name, address and card. The licence
  service keeps the provider's customer and subscription ids and nothing else about the
  buyer. The provider is told the server's public key and nothing else about
  the server.
- A buyer's email address passes through the service when it writes to them: after a
  purchase, when they ask for a new key, and when their licence goes to another
  server. It stores neither the address nor the letter. Cloudflare carries the letter, and lists for a month who was written to.

The service forgets by itself: a day's traffic after two months, a relay's
report after eight days, a change of server or of name after a month, a server's
name three months after it was taken out of the zone, and a licence, or a name its
owner gave up, a year after it ended.

## Signatures

Every signature is Ed25519, written in base64url without padding, over one
message: the text `kroma-identity/1`, the purpose, then each part, each of them
preceded by its length in bytes as a 4-byte big-endian number.

| Purpose | Signed by | Parts |
| --- | --- | --- |
| `pass` | the licence service | the pass's payload |
| `name` | a server, and only its core | the payload of a request about its name |
| `plus` | a server | the payload of a request to the licence service |
| `name` | a server, and only its core | the payload of a request about its name |
| `relay` | a server | the relay's name, the challenge of its connection |
| `seal` | a relay | the relay's name, the challenge of the server's connection |
| `visit` | a relay | the nonce of the server's connection, the visitor's address, the bytes they already sent |
| `usage` | a relay | the payload of its report |

A signature made for one purpose proves nothing for another, and the lengths
keep two different lists of parts from being the same message.

## The server's key

The server makes its key on its first start and keeps it for good, because a
licence is bound to it. A backup carries it, so a server restored from one keeps
its licence. The core keeps the secret half to itself: no module and no admin
page is ever shown it.

The module that looks after the licence reaches it through two calls, which the
core answers only when the module's manifest declares a write of `remoteRelay`:

| `HostCtx` | Answers |
| --- | --- |
| `server_key()` | the public key, in base64url |
| `sign_for_plus(payload)` | the signature of `payload` for the purpose `plus`, and for no other |

What the module gets back from the licence service goes in the setting
`remoteRelay`, which the core reads to open and close its connections:

```json
{
  "pass": "v1.<payload>.<signature>",
  "zone": "<the domain every server's name is under>",
  "host": "<the host its owner chose for this server, left out without one>",
  "relays": [{ "name": "<the relay's name>", "address": "<host>:443", "key": "<its public key>", "sealed": true }],
  "names": "https://plus.kroma.tv/v1/name"
}
```

`null` closes them. The relay's challenge is signed by the core alone, so a
module can neither answer one nor have one answered. `sealed` says that the relay
[seals what it says to a server](relay.md#what-the-two-say-to-each-other), and is left out
for one that does not.

## The server's name

Before it asks for [a certificate](relay.md#the-certificate-of-a-servers-name),
the core sends `POST /v1/name` with `{server, payload, signature}`. The payload is
the JSON text `{to, ts, account, host}`: the host it is sent to, the time in unix
seconds, the URL of the account the certificate will be asked from, and the host
the certificate is for. The answer is `{host, wait}`, where `wait` is how many
seconds to leave before the authorities can be sure to read the records.

## The pass

`v1.<payload>.<signature>`, the payload being JSON in base64url:

| Field | Meaning |
| --- | --- |
| `lic` | the licence, a random id |
| `srv` | the public key of the one server it is for |
| `iat`, `exp` | when it was made and when it ends, in unix seconds, a day apart |
| `bps` | the most bits a second the relay carries for it, `null` for no limit |
| `hosts` | the names the server is reached by besides the one its key gives it; left out when it has none |

The server asks for a new one every six hours, and every quarter of an hour while its
licence is blocked or over, so that it is back soon after. A relay checks a pass
with the public keys it holds and asks nobody, so opening a connection costs no
round trip, and the licence service can be down for half a day before anyone
loses the relay.

A pass is not a secret worth stealing. When a server connects, the relay sends
it a random challenge and lets it in only if the answer is signed by `srv` over
the relay's own name and that challenge. [The relay](relay.md) has the rest of
that conversation.

## What a server asks

`POST /v1/server` with `{server, payload, signature}`, where `server` is its
public key and `payload` the JSON text it signed for `plus`. Each payload says
what it asks (`act`), which service it asks (`to`, the host) and when (`ts`, in
unix seconds, at most five minutes from the service's clock):

| `act` | With | Answers |
| --- | --- | --- |
| `activate` | `key` | the `licence` that key stands for, and the way through a `relay` |
| `pass` | | the `licence` the server holds, and the same; both `null` without one |
| `key` | | a new licence key, which replaces the one before |
| `release` | | the same, and the server no longer holds the licence |
| `name` | `name` | the same as `pass`, once the server goes by that name, or by its own again for `null` |
| `domain` | `domain` | the same, once the server answers at that domain too, or no longer for `null` |
| `place` | `place` | the same, with relays in that place, or in the best again for `null` |
| `times` | `times` | `{noted: true}`: how many milliseconds the server waits for each place, by its `id` |
| `buy` | `plan`, `every` | the `url` of the page that sells that plan, by the `year` or by the `month` |
| `manage` | | the `url` where the buyer changes plan or card, cancels, and finds their invoices; to a server the licence moved to, the payment provider's sign-in and nothing of the buyer's |

`relay` is `{pass, zone, host, domain, names, relays: [{name, address, key}], measure}`:
where the relays are, the public key each one proves itself with, the domain the
server's own name is under, the host its owner chose when they chose one, the
domain of theirs they attached when they did, and where the server asks for the
records of its host. It is `null` while a licence is blocked
or has ended, because a relay lets in whoever shows a pass newer than the block.
`measure` is `{to, posts: [{id, address}]}` while there are relays in more than one
place: one of them in each, and where the server says how long each took to answer.

`licence.place` is `{chosen, at, open: [{id, country, city}]}`: the place the owner chose,
the one the relays are in, and those there are to choose. Without a choice it is the one
the server reaches fastest, by what it measured: a film goes through the relay on its way
out of the house, so one beside the house is no detour for anybody. Until it measured, it
is the nearest by what Cloudflare says of where the request came from. A server leaves a
place only for one that is faster by a fifth and ten milliseconds, or for one with room
when its own has none and the other is not much farther. A place none of whose relays is
there gives way to the next. A server that changes place is told of the relays in both
for an hour, so nobody whose resolver still knows the old addresses finds a closed door.

The answer names what a person has to know: `not-signed`, `clock` (with the
service's `now`), `unknown-key`, `already-licensed`, `moved-too-often` (five
servers in thirty days), `no-licence-or-already-asked`, `not-on-sale`,
`not-paid-here` (a licence that was given has nothing to manage),
`too-many-requests`, for a name `name-invalid`, `name-refused`, `name-taken`
and `renamed-too-often`, and for a domain `domain-invalid`, `domain-elsewhere` and
`dns-silent`.

### A name somebody chooses

A licence has one name at a time, 3 to 32 letters of `a` to `z`, digits and single
hyphens, and may change it three times in thirty days. It belongs to the licence, so
it goes along to another server. The first host stays in the DNS until the server
asks for a certificate for the new one, then it stops answering.

Refused are the names a zone or a mail program needs, words that make a page look
like the sign-in of somebody else, the names of big services, and insults. Digits
that stand for letters are read as letters. The lists are in
`packages/plus/worker/names/kept-words.ts`.

A name its owner gave up, or whose licence ended, stays closed to everybody else for a
year. The people of the old server still have its address, and whoever got the name
would be sent their passwords. One the operator took back is closed to the licence that
had it as well.

### A domain of their own

Somebody who has a domain points a name under it at their server with one `CNAME`
record, `films.example.ch` to `max.<zone>`, then attaches it. The server answers at
both, and nobody has to sign in again. The service looks the record up over HTTPS
before it takes the domain, so nobody attaches the domain of somebody else, and one
that two licences claim is the one's it leads to now.

A certificate authority that looks for the `CAA` record of the domain follows the
`CNAME` to the one of the server's own host. So the account that may have a
certificate for the host is the only one that may for the domain, and neither the
owner nor the service writes anything more. That is also why only a `CNAME` will do:
with the relay's address there instead, whoever runs the relay could have a
certificate signed for the domain. DNS allows none on the bare domain, so it is always
a name under it.

The record leads to one host. When that host changes, by another name or by a move to
another server that has no chosen name, the domain is taken away until its owner
points it at the new one and attaches it again.

### The licence key

A licence key is 125 random bits, and the service stores only its hash. Nobody
can look a key up again, so showing one makes a new one. The one exception is the
first key of a licence that was paid for: the service works it out from its own
seed and the subscription, so it can show it to the buyer until a server uses it.

A buyer who lost their key asks the site, which sends `POST /v1/recovery`, `{email,
lang}`. The service looks for that address among the provider's customers, compares it
whole, and writes to the address the provider holds. The letter has a link for each of
their licences that still runs. The answer is the same `202` for every address and
comes before anything is looked up, so it tells nobody who is a customer.

What the link holds is after its `#`, 256 random bits of which the service stores the
hash. It works once, for an hour, and a licence gets three a day at most. The page makes
the key when the reader presses a button, with `POST /v1/recovery/key`, `{token}`,
because mail services open the links they carry. The new key replaces the old one and
ends the other links. The server that holds the licence keeps it, and cannot replace the
new key for a quarter of an hour, and the moves made before no longer count. So a buyer
whose key somebody else used can always take the licence back.

They hear of it: when a paid licence goes from one server to another, the service writes
to the address the provider holds, in the language the provider says they read, with
the way to a new key.

A licence that was given has no address to write to. The operator makes its new key.

## Buying one

`GET /v1/plans` is the price list. A plan whose `isAvailable` is false is shown and
cannot be bought: the relays have no room for it. `yearly` is its price for a year, and
`monthly` its price for a month, left out where it is sold by the year alone. A licence is
a subscription that renews by itself, sold on a page of the payment provider's. There are
two ways to it, and both take `every`, `year` or `month`, and `year` when it is left out.

A server asks with `buy`, and the subscription carries its public key. Nobody types
a key: the licence belongs to that server the first time the subscription is
announced, and follows its own key after that. A server whose licence still runs is
refused another.

The site asks with `POST /v1/orders`, `{plan, every, lang}`, for somebody who has picked a
plan there. The provider sends them back with the name of their purchase, which only
their browser is given. `POST /v1/orders/state`, `{order}`, answers what became of
it: `{state: "ready", key, plan}` while no server uses the licence, then `used`,
`unpaid` before the payment is through, `ended` once it was given back. The page
opens the buyer's own server with the key after the `#` of the address, which a
browser sends to nobody, and the administrator turns it on there with one press. A
letter in their language takes the buyer back to that page if they closed it.

The provider announces every change to `POST /v1/stripe`, signed. The service
believes no announcement for what it says: it reads the subscription again and
writes down what that pays for, so events that arrive late, twice or out of
order end in the same licence.

| The subscription | The licence is paid until |
| --- | --- |
| is paid | the end of the year or the month it is in |
| will not renew | the same, and says so |
| could not be renewed | the end of the last one that was paid |
| was stopped before that | the day it stopped |
| was never paid, its first payment having failed late | the day it was bought |

A payment that is given back in full, or disputed, stops its subscription, and so
the licence, whoever gave it back. The operator gives back the last payment, or
the whole months that are left of its year, from the operator's page. Either one
stops the subscription.

## When a licence is slowed or stopped

| What happened | What the relay does |
| --- | --- |
| the month's traffic is used up | 4 Mb/s until the first of the next month, in UTC |
| the last paid day is over, and a renewal is late | stops fourteen days after it |
| the last paid day is over, and nothing renews it: cancelled, paid back, or given until then | stops |
| the operator slowed or blocked it | what the operator chose, with a reason the server's administrator reads |
| something other than KROMA answers at its address, two days in a row | stops until the operator lets it go again |

The relay hears a speed or a stop, never which of these it was. A terabyte is
counted in steps of 1024, as KROMA writes every size.

### The look from outside

A relay cannot read what it carries, so it cannot tell a film from anything else. The
service opens every server's address once a day instead, as a visitor who is signed in to
nothing: `/api/health` and the first page. It opens an attached domain too, and takes it
from the licence when it no longer leads to the server. Something else at one of the two
is something else.

| What it finds | What it counts as |
| --- | --- |
| the health of a KROMA server, and no page but KROMA's | KROMA: the count starts again |
| a page that is not KROMA's, or anything else where the health should be | something else: one day |
| no answer, a redirect, an error | nothing: the count stays |

On the second day the licence is blocked, its server's administrator reads why, and
support@kroma.tv gets a letter with the address. The database keeps the count and the
time of the last look.

## What a licence cannot stop

A server is open source, so a changed one can say anything about itself. That is
why a plan is a volume a month and a speed, which a relay measures, and never a
number of accounts, which only the server could tell. Any number of people and of
homes can be behind one licence, and whoever holds a server's key can answer for
it. None of that gets more out of a relay: they all share one volume and one
speed, and a licence the operator blocks is dropped within a minute. A pass that was already signed is good for up to a day, which
is why a licence moves at most five times in thirty days.

The look from outside finds a server that serves another site. It does not find a changed
server that answers like KROMA and carries something else for those who know how to ask.
Its volume and its speed are the limit of what that is worth.

What a relay lets in rests on two keys: the service's, which signs passes and
never leaves it, and the server's, which answers the relay's challenge. Changing
the server's code gives neither.

## The traffic report

Every minute, a relay sends `POST /v1/relay/usage` with
`{relay, payload, signature}`. The payload is the JSON text
`{batch, ts, usage: [{lic, bytes}]}`, where `bytes` is what the relay sent out
for that licence, in both directions together, since the last report. A `batch`
sent twice is counted once. A relay that carried nothing sends an empty `usage`,
and one that starts reports at once, so the service knows which relays are there.

The answer is `{limits: [{lic, bps, blocked}]}`, one entry for each licence in
the report. The relay applies it to the connections already open, so a licence
is slowed down or stopped within a minute. When a report gets no answer, the
relay keeps the last limits it had and sends that same batch again, because the
first one may have been counted. A report is counted up to a week after it was
made, on the day it was made.

A connection that goes straight to the server does not pass through a relay and
is never counted.
