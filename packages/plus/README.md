# @kromatv/plus

The Cloudflare Worker at `plus.kroma.tv`. It knows which server holds a KROMA+
licence, signs the pass a relay lets that server in with, adds up what each
licence used, and says when to slow one down or stop it.

What it stores, what a server and a relay send it, and what none of them may
learn is in [`docs/kroma-plus.md`](../../docs/kroma-plus.md). That document is
the contract; this one is how to run the thing.

## Routes

| Route | Who calls it | Answers |
|---|---|---|
| `POST /v1/server` | a KROMA server, signed with its own key | a pass, its licence, a new licence key, or the page that sells or manages one |
| `POST /v1/name` | the same server, which says what account its certificate is asked from | the host that is its own, and how long until the zone says so |
| `POST /v1/relay/usage` | a relay listed in the table `relays`, signed with its own key | how fast each licence it reported goes from now on |
| `GET /v1/relay/program` | a relay this service set up | the program it should run, `RELAY_PROGRAM` |
| `GET /v1/plans` | anyone | the plans on sale and what a year and a month of each cost |
| `POST /v1/orders` | the site, for somebody who picked a plan | the page that sells it |
| `POST /v1/orders/state` | the site, for whoever is back from paying | the licence key while no server uses it |
| `POST /v1/recovery` | the site, for a buyer who lost their key | the same for every address, then a letter to the buyer |
| `POST /v1/recovery/key` | the site, for whoever opened that letter's link | a new licence key, once |
| `POST /v1/stripe` | Stripe, signed with the endpoint's secret | that it heard |
| `GET /operator` | the person who runs the service, with a passkey | every licence with its traffic, and where its server is reached, and the forms that give, slow, block, re-key or pay one back, or take its name back |
| `GET /health` | anyone | whether the database answers and a pass can be signed |

A nightly cron deletes the traffic of the months before last, the reports and
moves that no longer count, and the licences that ended a year ago. It also
takes the names of the servers without a licence out of the zone, then opens the
address of every server from outside and stops the ones that show something other
than KROMA two days in a row.

## The files

- `worker/plans.ts` is what each plan includes.
- `worker/standing.ts` is every rule that slows or stops a licence, with no
  database under it.
- `worker/servers.ts` answers a server, `worker/relays.ts` a relay.
- `worker/store.ts` is every SQL statement. The tests run them, and the
  migrations, on a real SQLite.
- `worker/fleet/` keeps the relays, and rents servers for them.
- `worker/names/` writes the servers' names in the relays' zone, through
  Cloudflare's API, and says which names their owners may choose and which domains
  they may attach.
- `worker/outside/` opens the servers' addresses once a day.
- `worker/billing/` is everything Stripe: what is on sale, the pages that sell and
  manage a licence, and the announcements that write one down.
- `worker/mail/` is what the service writes to buyers, in the languages of the site.
  `bun run i18n` checks its words with the others.
- `worker/recovery/` makes a new key for a buyer who lost theirs.
- `worker/door/` is how the operator signs in: the passkeys, the invitations and
  the session.
- `worker/look/` is how a page the operator sees is dressed: the design's own
  colours and type, and its fonts, which the Worker serves as files.
- `worker/operator/` is the page behind that door. It is drawn on the
  server, runs no script and loads nothing but its fonts. Every answer says
  `no-transform`, or Cloudflare would add its analytics script to it.
- `worker/identity.ts` builds the signed bytes `server/crates/kroma-pass` builds
  in Rust. Both are tested with that crate's `vectors.json`.

## Deploying

Once:

```bash
cd packages/plus
bunx wrangler d1 create kroma-plus --location weur   # paste the id into worker/wrangler.jsonc
bun run migrate
bun run deploy
bun scripts/new-seed.ts | bunx wrangler secret put PASS_SEED --config worker/wrangler.jsonc
```

`new-seed.ts` prints the matching public key on its error output. Every relay is
configured with it. A new seed ends every pass within a day, so give the relays
both public keys first and change the seed after.

Then, for each change:

```bash
bun run migrate
bun run deploy
```

The letters leave from `no-reply@kroma.tv`, which `kroma-mail` already set up. Turn
**Email preview** off for kroma.tv, under Email Sending in the Cloudflare dashboard: it
keeps a copy of every letter for a week, and a letter to a buyer holds a link to a key.

The relays are in the table `relays` of the database. One set up by hand
([how](../../docs/relay.md#run-one)) is added with its name, the address servers
connect to, the IP address visitors reach it at, its public key, and how many
terabytes a month the plans sold for it may add up to:

```bash
bunx wrangler d1 execute kroma-plus --remote --config worker/wrangler.jsonc --command \
  "INSERT INTO relays (name, address, ip, key, room_tb) VALUES ('eu1', '192.0.2.1:443', '192.0.2.1', '...', 17)"
```

It opens with its first report, within a minute. From then on every server is told of
it when it asks for a pass, and its name leads there too. A relay that has not reported
for ten minutes is left out of the names until it does again, unless none of them has.
`place` is where it is, one of `worker/fleet/places.ts`, Germany when it is left out: a
server goes through the relays of one place.
`sealed` says that the relay [seals](../../docs/relay.md#what-the-two-say-to-each-other)
what it says to a server, 0 when it is left out. Set it to 1 once the relay runs a program
that does, never before: a server that is told so does not connect in the open any more.
A relay this service sets up has it from the start.
`leaving_at` is when one stops being used. Set it once another one has opened, and leave
the relay running for a day after it, until every server has heard and every film has
ended.

### Relays on servers it rents

With the secret `HETZNER_TOKEN` and a `RELAY_PROGRAM` the service sets relays up itself, at
[Hetzner](https://www.hetzner.com/cloud), up to `MOST_MACHINES` at once and one a day.
Every five minutes it looks whether the relays still have room for the biggest plan and
carry less than 600 Mb/s each. If not, it rents a CPX02 in Germany, or in Finland when
there is none, for 6.50 EUR a month before tax at most, and may sell 17 TB on it.

Nobody signs in to such a server. It takes the system's security updates by itself, and
asks every quarter of an hour which program to run: the url and the sha256 of a
[`relay@` release](https://github.com/kromatv/kroma/releases?q=relay%40) in
`RELAY_PROGRAM`. So a deploy with another one there updates all of them, and nobody's
film is cut. Its first start is the script in `worker/fleet/first-start.ts`.

A server whose relay has not reported after half an hour is given back, and so is one
whose relay left a day ago. `support@kroma.tv` gets a letter when a server is rented, when
none could be, and when any relay falls silent.

In the same run it keeps `relay.` and the zone's name at the addresses of all relays in
use, for a program that watches them from outside. No server is found by that name.

The token comes from the Hetzner console, in a project that holds nothing else: Security,
API tokens, **Read & Write**.

```bash
bunx wrangler secret put HETZNER_TOKEN --config worker/wrangler.jsonc
```

## The servers' names

`RELAY_ZONE` is the domain every server's own name is in. Use one that holds
nothing else: never `kroma.tv`. Until the steps below are done, `/v1/name`
answers 503 and no server gets a certificate.

1. Put the domain on Cloudflare and sign it with DNSSEC.
2. Turn off Universal SSL in it (SSL/TLS, Edge Certificates). While it is on,
   Cloudflare [adds its own authorities](https://developers.cloudflare.com/ssl/edge-certificates/caa-records/)
   to the CAA records it answers with and does not show them in the dashboard.
   One of them is the authority the servers use, for any account.
3. Add one CAA record at the root: flag `0`, tag `issue`, value `;`. It forbids
   every authority to sign for any name in the zone. Each server's own CAA
   record then makes the one exception.
4. Write the domain in `RELAY_ZONE` and the zone's id in `RELAY_ZONE_ID`.
5. Make an API token with the permission Zone, DNS, Edit on that one zone:

```bash
bunx wrangler secret put RELAY_ZONE_TOKEN --config worker/wrangler.jsonc
```

Then check what the internet is told. The root answers `0 issue ";"` and nothing
else, and the name of a server that asked answers one line, with its account:

```bash
dig +short CAA <domain>
dig +short CAA <server>.<domain>
```

A server takes one address record for each relay, and one CAA record. A zone on
Cloudflare's free plan holds 200 records, which is 100 servers behind one relay and 66
behind two. A paid plan holds 3,500.

When a relay opens, falls silent or leaves, every server's records follow when it next
asks for a pass, within twelve hours, and twenty more of them each night.

## Selling

Nothing is on sale until `OFFERS`, `STRIPE_KEY` and `STRIPE_WEBHOOK_SECRET` are
all set. Two more settings in `worker/wrangler.jsonc` say who sells, and where:

| `SELLER` | Who the buyer's contract is with | Tax |
|---|---|---|
| `operator` | whoever holds the Stripe account | theirs to charge and declare, in each country they sell in |
| `stripe` | Stripe, as the merchant of record (Managed Payments) | Stripe's, for 3.5 % more |

`SOLD_IN` lists the countries a buyer may live in, and is empty for all of them.
Checkout cannot refuse a country, so a purchase whose billing address is outside
the list is paid back in full and ended the moment Stripe announces it. The price
list names the countries, so that a page can say it before anyone pays.

Managed Payments sees to the taxes of 82 countries. These are not in the list yet:

| Countries | What they wait for |
|---|---|
| The European Union, Iceland, Liechtenstein, Norway, the United Kingdom | a representative there, for the GDPR and the Digital Services Act |
| Albania, Georgia, Gibraltar, Moldova, Serbia, Thailand, Turkey | a representative there, which their law asks for or may |
| Canada, Indonesia, Japan, Singapore, Vietnam | a look at their register of network services, and an entry in it if a relay belongs there |
| Egypt, Kazakhstan, Kyrgyzstan, Laos, Qatar, Saudi Arabia, Tajikistan, Uganda | a sure answer on what they allow a VPN, which a relay looks like |
| Ghana, Malaysia, Mexico, the Philippines, South Africa | a phone number for KROMA+, which their law asks a seller to show |
| Ukraine | nothing: it asks a seller who is a person to show where they live |
| Armenia, Azerbaijan, Barbados, Bermuda, the British Virgin Islands, Brunei, Cameroon, the Cayman Islands, Israel, Kenya, Kuwait, Macau, Nepal, Nigeria, South Korea, Zambia, Zimbabwe | a look at what their law asks a seller to show |
| India | nothing: it asks whoever carries traffic to keep logs this service does not make |
| Belarus | nothing: the sanctions against it |

`room_tb` of a relay is how many terabytes a month the licences that run may add up to
on it, the free ones included. The relays that are there count together. A plan that no
longer fits stays on the price list, where the site shows it as not available, and opens
again when a licence ends, or when there is more room. `"isHeld": true` in a plan of
`OFFERS` does the same by hand. A renewal and a change of plan are never refused. The
first relay carries about 4 TB of films a month, because its host allows 8 TB and a film
counts on its way in and on its way out. Ten sells more than that, since few people use
up what they pay for: look at the traffic on the operator's page, and rent a wider line
before it passes 3 TB in a month.

A test key (`rk_test_`, `sk_test_`) sells only where `PUBLIC_URL` is on
`localhost`: its cards are ones anyone can type, so on the live service it would
give licences away. Try a purchase on this machine:

```bash
bunx wrangler dev --config worker/wrangler.jsonc --local --var PUBLIC_URL:http://localhost:8787
stripe listen --forward-to localhost:8787/v1/stripe
```

Once, for each Stripe account:

1. Open the shop. The script makes the prices of every plan, the page where a
   buyer changes their card or plan, cancels and finds their invoices, and the
   endpoint that hears of payments. Its key writes Products, Prices, Customer portal
   and Webhook Endpoints, and is only for this. The settings to copy into
   `worker/wrangler.jsonc` come on its error output, the endpoint's secret on its
   output:

   ```bash
   read -rs STRIPE_KEY && export STRIPE_KEY
   bun run --silent shop --home 29,3 --family 59,6 --circle 99,10 --currencies usd,eur,chf > secret
   [ -s secret ] && bunx wrangler secret put STRIPE_WEBHOOK_SECRET \
     --config worker/wrangler.jsonc < secret
   rm secret
   ```

   Each plan has the price of a year, then that of a month. Leave the second one out,
   and the plan is sold by the year alone. A price is the same number in every currency
   listed. Whoever pays in another one pays the first of them converted, at Stripe's
   rate.

   Run again, it changes what differs and adds nothing. A plan made by hand in the
   dashboard is taken over when the lookup key of its price is the plan's name, such
   as `plus-home`, and `plus-home-monthly` for its month. Stripe shows the secret only
   when it makes the endpoint, so a second run has none to give.
2. Make the restricted key the Worker runs with. It writes Checkout Sessions, Customer
   portal, Subscriptions and Refunds, and reads Customers and Invoices.

   ```bash
   bunx wrangler secret put STRIPE_KEY --config worker/wrangler.jsonc
   ```

3. When the operator is the seller, put the addresses of the terms and of the
   privacy notice in the public details, which the box a buyer ticks links to.
   Take only payments that go through at once, such as cards and TWINT, and have
   Stripe send receipts and a reminder before each renewal.
4. When Stripe is the seller, turn Managed Payments on in the account, and put the
   addresses of the terms and of the privacy notice in its Checkout settings. The
   script gives each product a tax code Managed Payments accepts.

On the page where they manage their subscription, a buyer changes plan whenever they
like, up or down, and goes from months to years or back. What they choose starts at
once, and what is left of what they had is taken off its price or kept as a credit in
Stripe. Each night the Worker puts the plans of `OFFERS` that are not held on that
page, and no other.

To change a price, make the new one in Stripe, put it in `OFFERS`, and move the old
one to that plan's `past`: `"past": ["price_..."]`. New buyers pay the new price, and
whoever pays the old one goes on doing so until their subscription is moved in Stripe,
which the terms allow from the first renewal at least 30 days after an email. An
announcement for a price that is nowhere in `OFFERS` is answered 500, and Stripe
repeats it for three days.

## Paying a buyer back

The operator's page gives back the latest payments, or the whole months that are left
of the year, and stops the subscription. Whoever pays by the month has none left. The
latest payments are all those of the last fourteen days, since a buyer who changed plan
made two, or the last one when it is older. The months count at the price of the plan
the buyer has now, with the credit a smaller plan left them, and come out of the newest
payment first. A refund made in Stripe's dashboard or by Link's support does the same
when it is for the whole payment. One for a part of it changes nothing here, so stop the
subscription there too when that is what was agreed. An error on that page means Stripe
refused: nothing was paid back, and the Worker's log has the call and its status.

## The operator's page

`/operator` opens to a passkey, unlocked with a face, a finger or a code, and
stays open on that browser for twelve hours. Nothing else opens it, and no
password exists. A new device needs an invitation, which lets one passkey in and
is then spent:

```bash
bun run --silent invite 2> link > invitation.sql
bunx wrangler d1 execute kroma-plus --remote --config worker/wrangler.jsonc --file invitation.sql
cat link   # open it on the device, within a day (--days for longer)
```

A passkey a phone syncs works on its owner's other devices. To shut one out,
delete its row in `passkeys`: its sessions end with it. Changing `PASS_SEED` ends
all of them.

A licence whose server has an address shows it as a link, and the domain its owner attached, with the day the service last
looked at it from outside. A name that misleads, or that belongs to somebody else, is
taken back there. It stops answering within minutes, the server goes by its own address
again, and the name stays closed for a year, to the licence that had it too.

## Giving a licence

The operator's page gives one. Without it, `scripts/grant.ts` prints a new
licence key on its error output and the statement that stores it on its output:

```bash
bunx wrangler d1 execute kroma-plus --remote --config worker/wrangler.jsonc \
  --command "$(bun scripts/grant.ts --plan unlimited --note 'for life')"
```

`--plan` is any plan of `worker/plans.ts`, and `--until 2028-01-31` gives it an
end. The key is shown once and stored as a hash.
