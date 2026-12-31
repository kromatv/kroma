# Reaching the server directly

A server published through a tunnel (`https://kroma.example`, cloudflared on the
NAS) is slow to reach from the house it sits in: every request leaves for the
tunnel provider's edge and comes back down the tunnel. A client that is signed in
through the public address and can reach the same server on its own network
switches to that address, and goes back to the public one when it stops
answering. No certificate is involved: that route is plain http to a private
address.

Away from home there is a second one: the server's own public address, over
https, once the router forwards port 443 to it and an authority has signed a
certificate for that address. The operator turns it on, by itself or along with
KROMA+, whose [relay](relay.md) is then the backup. See
[the public address](#the-public-address).

## The offer

`GET /api/server/direct` (bearer) answers on the base the client was configured
with, never on a direct route:

```json
{
  "instanceId": "…",
  "routes": ["http://192.168.1.2:4040"],
  "nonce": "64 hex",
  "answer": "64 hex",
  "sameNetwork": true
}
```

- `routes` are this machine's private IPv4 addresses (RFC 1918) on the port the
  server listens on, the one the routing table leads with first. Loopback,
  link-local and container or tunnel interfaces (`docker*`, `br-*`, `veth*`,
  `tun*`, `wg*` and the like) are left out. A server bound to loopback has none,
  one bound to a single address has that one. The public address, as
  `https://203.0.113.7`, comes last while its route is open.
- `nonce` and `answer` are a challenge, held in memory for a minute and good once.
- `sameNetwork` is true when the caller's address (after the trusted-proxy rules
  in [network](setup/network.md#behind-your-own-reverse-proxy)) is itself
  private, is this server's own public IPv4, or shares a `/64` with one of this
  machine's global IPv6 addresses. The public IPv4 comes from an echo
  (`KROMA_PUBLIC_IP_URL`, `https://api.ipify.org` by default, empty to never
  ask), asked through the core's `Fetch` under the `address` purpose, and
  unknown until it first answers. The server asks once when it starts, so an
  offer reads the last answer at once and asks again in the background once it
  is ten minutes old. Only an offer made before the first answer waits for it.

Admin → Réseau → Réglages → *Connexion directe à la maison* (`directConnections`, on by
default) turns off the routes at home: `routes` then holds the public address at
most, and the echo is never asked.

## The proof

A client does not trust a route because something answered at that address. A
hotel network can have its own `192.168.1.2`, and a host there can copy this
server's `/api/health`, `instanceId` included, since that route is public.

So the client sends the nonce down the route,
`GET <route>/api/server/direct/proof?nonce=` (public, 30 a minute per address),
and takes the route only if the body carries the offer's `answer`. The server
gives the answer once, and only to a request that:

- comes from a private address that is not this machine itself, or arrives on the
  HTTPS listener from a public one while the public route is open, and
- carries no forwarding header (`X-Forwarded-For`, `CF-Connecting-IP`, `CF-Ray`,
  `Forwarded`, `Via`, …) from a peer the server has not been told to trust.

A host elsewhere that relays the nonce to the public address arrives with a
public `CF-Connecting-IP` and is told nothing. A host that answers by itself
cannot know the answer. The second rule covers a proxy nobody named in
`KROMA_TRUSTED_PROXIES`: its requests arrive from a private bridge address, and
without the rule a relay through it would look like a neighbour.

On the public route the certificate is what names the server: the client only
completes the handshake with whoever holds the key signed for that address. The
proof is asked there too, so a client treats every route alike, and an address
that now belongs to another KROMA server is refused.

The design first asked for a `204`. A bare status proves nothing, because any
host can send one, so the proof answers with the secret instead.

## The public address

The setting is `remoteDirect`, off by default. Entering a KROMA+ licence or
paying for one turns it on, unless the operator switches **Connect directly when
possible** off first. The module writes it once, when the licence arrives: a
server that already had a licence keeps what it had, and turning the setting off
later leaves it off.

While it is on, a server whose own HTTPS is off binds a second listener on
`httpsPort` (4443), with no restart (`server/src/boot/door.rs`). It is there for
the router alone: `httpsEnabled`, the redirect and the address shown to the admin
do not change, and it closes when the setting goes off. `KROMA_HTTPS=0` forbids
it. A server that already serves HTTPS uses that listener.

`tv.kroma.remote` asks the router over UPnP to forward port 443 to the HTTPS
listener, or, when the router refuses that port, the listener's own. It writes
the address and the port in `remoteDirectAddress` and clears it when the forward
goes away. The core then looks after the certificate
(`server/src/boot/public_certificate.rs`, every 30 s):

1. `internet_address` keeps the address only if it is public and on port 443: an
   authority checks an address on ports 80 and 443 alone.
2. `Keeper` (`kroma-tls`) asks [Let's Encrypt](https://letsencrypt.org/docs/profiles/)
   for a certificate naming the address, under the `shortlived` profile, the only
   one it signs addresses with. A certificate lives 160 hours.
3. The authority connects to port 443 and checks the answer the listener shows
   to the `acme-tls/1` protocol ([RFC 8737](https://www.rfc-editor.org/rfc/rfc8737),
   [RFC 8738](https://www.rfc-editor.org/rfc/rfc8738)). Nothing listens on port 80.
4. The route opens, and the offer names `https://<address>`. The listener of a
   server whose HTTPS is off shows the signed certificate to everyone. The one
   that also serves the house shows it to a public address, and its self-signed
   one to a private address, where people have already trusted it.

A certificate is renewed after 72 hours and withdrawn after 156. A failure is
tried again after 15 minutes, then twice as long each time, up to 6 hours, which
stays under the authority's
[limits](https://letsencrypt.org/docs/rate-limits/). An address that changes is
signed for at once. The account and the certificate are kept in the data folder,
in `tls/account.json` and `tls/public.json`, readable by the server alone.

`GET /api/admin/network/public-route` (`settings.manage`) says where it stands:
`closed`, `asking`, `refused` with the reason and the next try, or `open`.
`KROMA_ACME_DIRECTORY` names another authority, for a test against
[Pebble](https://github.com/letsencrypt/pebble).

## Which browsers may read the LAN answers

The web client on `https://kroma.example` reads answers from
`http://192.168.1.2:4040`, a different origin, so the LAN listener's CORS policy
also admits the origins this server is served at publicly:

- the origin of `KROMA_WEB_URL`, when it is set;
- the `https://<Host>` of an offer request that reached the server through a
  trusted proxy with `X-Forwarded-Proto: https`, remembered in memory (eight at
  most). A request from any other peer teaches nothing.

Preflights are cached for two hours (`Access-Control-Max-Age: 7200`, Chromium's
ceiling), so the `Authorization` header does not cost a second round trip on
every request.

## The client

`@kromatv/client` carries a route (`client.route`): the configured base, and a
direct base once one is in use. API requests go to the direct base; a request
there that fails before an answer, or is still waiting when the route is dropped,
drops the route and is sent again on the configured base when it is idempotent
(`GET`, `HEAD`, `OPTIONS`, `PUT`, `DELETE`). A `POST` is not sent twice: the
server may already have acted on it. A connection that dies in silence fails no
request for minutes, so one that has waited four seconds asks `/api/health` on
both bases, and the route is dropped when only the configured one answers.

Media URLs (streams, artwork) follow a direct route at home only when the client
was built with `directMedia`. A stream follows the public address in every
client, because an https page may play an https video from another origin.
Artwork alone can be held back with `directArtwork: false`: a picture then keeps one URL wherever the client is, so an image cache
keyed on the URL still finds a poster seen at home once the phone is away from
it. `client.baseUrl` stays the configured base: it names the server in storage
and in query keys.

`connectDirect` in `@kromatv/core` is one attempt: ask the offer, race
`/api/health` on every route for the same `instanceId` (1.5 s each at home, 5 s
for the public address), require the answer from the first that replies, then
switch. A public address is also compared with the configured base: it is taken
when its round trip is at most 100 ms, and past that only when the configured
base is half as far again or silent. On a simulated line of 280 ms that loses
1.5% of its packets, a film came at 1 Mb/s straight from the server and at
22 Mb/s through the relay, which makes up for each loss from nearer by and
paces its sending with BBR. `startDirectConnection` decides
when to try: on sign-in, when told the network is back, on coming back to the
foreground after a minute away, and every five minutes while on the configured
base. Signing out drops the route. `useDirectConnection` in `@kromatv/ui` binds
it to React with the engine's foreground and `online` signals.

A film that is playing survives the loss of the route. Shaka and hls.js ask for
it piece by piece, so each piece goes to the base in use at that moment
(`streamAddresses`). A player that holds the one URL it was given (a file in a
`<video>`, AVPlay, ExoPlayer, AVPlayer, VLC) keeps it while it answers; once it
is dead and the base in use answers, the title is opened again where it stands
(`reopenOnLostRoute`). What was buffered plays meanwhile.

## What each shell does

At home:

| shell | direct API | direct media | when |
| --- | --- | --- | --- |
| web, on a public https origin | yes | no | Chrome's `local-network` permission is `granted` and the offer says `sameNetwork`; on `prompt`, an offer whose button runs the probe |
| web, served on a private address or `.local` | already direct | already direct | nothing to do |
| Tizen, webOS (packaged, loaded off the set) | yes | yes | always |
| desktop (Tauri) | yes | yes | always |
| tv-native (Apple TV, Android TV) | yes | yes | always |
| mobile (iOS, Android) | yes | yes, artwork excepted | always, and again on every network change (expo-network) |

Away from home, every shell takes the public address for the API and for
streams, with no permission to ask, as long as the device trusts the authority.
A television too old to know Let's Encrypt's root fails the probe and keeps the
usual address. Artwork follows as at home.

Every television shell, and the desktop one, shares `@kromatv/tv`, which also
asks again whenever its health loop sees the server come back.

A page that asks an `http://` address for anything, answered or not, loses the
padlock and gets a *Mixed Content* line in Chrome's console. So a web page away
from home asks for none, even with the permission: it takes the server's word in
`sameNetwork`. At home it does ask, and the padlock goes with it while
*Connexion directe à la maison* is on. A browser at home the server cannot place
there, over a VPN for instance, keeps the usual address.

Safari and Firefox have no Local Network Access permission, so an https page
there cannot reach an `http://` address at all; the web shell does nothing. The
platform facts behind this table are in
[reference/direct-connection-platforms.md](reference/direct-connection-platforms.md).

The web shell names the route in the sidebar, under the build stamp:
*Connexion directe (192.168.1.2)*. On an https page at home, a public address
that answers from inside the house is taken like any other route, and the offer
to reach the local one is then not shown.

## The trade-off

On the LAN the bearer and the media travel over plain http, exactly as when the
server is opened at `http://192.168.1.2:4040`. Anyone who can watch or redirect
traffic on that network can read them. The proof keeps a client from handing
its bearer to a host on another network; it does nothing against someone already
on yours. An operator who does not accept that turns the setting off.

The public address costs something else: the server answers the internet
itself, so nothing filters what reaches it, the address is listed in public
certificate logs, and every account on the server learns it. That is why the
operator turns it on.

Narrower limits:

- a router that rewrites the source of port-forwarded traffic to its own LAN
  address makes a request from the internet look private. A relay would then
  pass the proof, provided it also sits on the client's network at the route's
  address. Do not forward the server's port with source NAT.
- a film that loses its route stops for a few seconds when little of it was
  buffered: the time to notice, and for a player that holds one URL, to open the
  title again.
- when the internet provider hands the address to someone else, a client already
  on it fails the handshake and goes back to its configured base, unless that
  person had a certificate signed for the address in the meantime. The server
  stops offering the old address at the router's next renewal, within 5 minutes.
- a router, or a Docker bridge, that rewrites the source of forwarded traffic
  makes every caller look private. On a server that also serves HTTPS to the
  house, the listener then shows its self-signed certificate, and apps stay on
  their usual address.
