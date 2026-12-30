# Signing a television in

Three roads, and a television takes whichever ones its platform allows. They all
end in the same place: the server holds a pending request until a signed-in
account approves it, then hands the waiting device an ordinary session that
shows up in the device list and revokes like any other.

| road | how the human points at the television | works from |
| --- | --- | --- |
| Quick Connect | reads four digits off the screen, types them | anywhere |
| nearby handoff, server-brokered | taps a row in a list, types the five characters the television shows | the same network, as the server perceives it |
| nearby handoff, heard on the link | taps a row in a list, types the five characters the television shows | the same link, provably |

Quick Connect is the floor. It asks a human to carry four digits between two
screens, which is slow and is exactly why it works everywhere: across subnets,
over a tunnel, from a phone on cellular, on a television that cannot do anything
else. It is never removed. `kroma login`, the module author's CLI, takes this
road too.

A server with no account has nobody to approve a request, so no road opens on it:
the television says that the server is not set up, shows the address to open in a
browser, and asks again every five seconds until the owner exists, when the code
takes the place of the notice. A server that does not answer is never read as an
empty one.

## What "the same network" means

The handoff lists a television only to a caller the server can place beside it.
The server is a rendezvous, not a member of the network it pairs: a television
and a telephone in one room pair through a server in another country, because
the only pair of addresses compared is theirs.

`same_network` (`server/crates/kroma-engine/src/services/pairing/handoff.rs`)
answers by how the two arrived:

- **private IPv4** (the server is on their network, seeing them directly): same
  `/24`. One home spans `.20` on ethernet and `.50` on wifi.
- **public IPv4** (the server is elsewhere, seeing them through their NAT): the
  very same address. A household leaves through one, and a `/24` across the open
  internet would span strangers.
- **IPv6**, either way: same `/64`. That is one prefix delegation, which is one
  LAN.

### The house the server sits in

Those three rules compare two addresses and nothing else, which is right for a
server that is somewhere else. A server at home sees its own house two ways at
once. A television that found it on the network arrives from `192.168.1.20`. A
browser on the tunnelled name (`https://kroma.example`) leaves the house and
comes back in, and arrives wearing the house's public address. One private, one
public: the rules above call that two networks, and the television was never
listed to that browser.

The server knows better, because it is in that house. It knows the public IPv4
the house leaves through (the echo behind `KROMA_PUBLIC_IP_URL`, the same answer
the [direct route](direct-connection.md#the-offer) uses) and the IPv6 prefixes it
holds an address in. So, on top of the three rules, `Household::joins` places
two devices together when both are in the server's own house and at least one
of them came in through its public face:

- one arrived from a private address, the other from the house's public IPv4 or
  from inside one of the server's own `/64`s;
- or both came in through a public face, one over each family.

A caller on the server's own machine arrives from loopback, which is on no
subnet: a browser on the same computer, or one behind a proxy that runs there.
It is in the house by definition, so it is placed beside a device on a subnet
this machine holds an address on.

Two private addresses stay under the `/24` rule: a house routed across several
subnets is still not settled by this. A server that does not know its public
address places nobody by it, and so does one whose admin switched *Connexion
directe à la maison* off, since that switch is also what forbids asking the
echo. The address is learned in the background the first time a television
announces, and kept: a list is never held up for it.

It is exactly as wide as the public-address rule already was. Under
carrier-grade NAT, a stranger sharing the house's public address can be shown
the televisions waiting in it, and cannot grant one without the check string on
its screen.

Three cases this cannot settle, all of which fall back to Quick Connect:

1. a home routed across several subnets;
2. a dual-stack home the server is not in, where the television arrives over
   IPv6 and the telephone over IPv4;
3. carrier-grade NAT, where strangers share one public address and can therefore
   see each other's beacons.

And one it cannot even see, which is why it is configuration rather than a
limit: a reverse proxy the server has not been told about. Its requests arrive
from its own address, the forwarding headers are discarded, and every client
looks like that one address, so the rule answers yes for every pair. Name it in
`KROMA_TRUSTED_PROXIES` (see [network](setup/network.md#behind-your-own-reverse-proxy)); a proxy
on the same host is loopback and needs nothing. Note that a beacon heard on the
link is unaffected either way, since it never asks the server where anyone is.

## What hearing it on the link adds

A link-local multicast does not cross a router, so hearing one is being in the
room. A television that can publish `_kroma-tv._tcp` puts a `proof` in the text
record, and `grant` accepts that **or** the address agreement above. All three
cases fall away for the shells that can publish and browse. Either settles
reach, and reach is all either settles: every beacon wants its check string on
top of one of them, never instead ([below](#who-may-raise-a-beacon)).

The proof is readable by anyone on the link. That is the trust boundary on
purpose: "anyone in the room" is what the feature means. Nothing about the
granting account travels in the record. A stranger who obtained a proof still
needs the check string to grant, and a stranger who raised the beacon gets
nothing from a tap: the person granting types what the real television shows.

## What each shell can do

| shell | publishes | browses | via |
| --- | --- | --- | --- |
| tv-native (Apple TV, Android TV) | yes | no | `@kromatv/lan-beacon` (the platform's own DNS-SD) |
| webos | yes | no | `@kromatv/mdns-beacon`, hosted by the JS Service beside the app |
| mobile (iOS, Android) | no | yes | `@kromatv/lan-beacon` |
| web, tv-native on a computer | no | no | server source only |
| tizen | cannot | no | server source only |
| roku (`tv.kroma.roku`) | no | no | Quick Connect only: the module that sideloads the channel hands it the server's address at launch |

A browser has no DNS-SD API, so neither television shell can raise the record
from its UI. webOS can host one anyway: it lets an app ship a **JS Service**
(Node) beside the browser, and a UDP socket is all multicast DNS needs -
`@kromatv/mdns-beacon` is that responder, written on `node:dgram` alone, so the
bundle a television carries has no dependency tree.

Tizen is "cannot" rather than "not yet", and the SDK is where that is settled.
Its TV profile ships web-API metadata and no rootstraps at all (compare the
`.core` profiles, which have them), so no native app or service can be built for
a television: third-party TV apps are web apps. And the TV profile's whole Web
Device API - Alarm, Application, Archive, Content, DataControl, Download, Exif,
Filesystem, Iotcon, KeyManager, MessagePort, Package, Push, SystemInfo and the
TV* modules - contains nothing that registers a DNS-SD service. The JS service
that ships the Smart Hub preview is not Node either (no `fs`, so no `dgram`).
A Samsung set is therefore found through the server.

Discovery is a port, not a platform check: `TvDiscoverySource` in
`packages/core/src/handoff/sources.ts`. Anything that produces rows implements
it, and `watchNearbyTvs` merges them by handle, keeping the heard copy of a
television found twice because that is the one carrying the proof.
`LanDiscoveryBridge` is the narrower shape the DNS-SD family shares, so Apple's
`NWListener`/`NWBrowser` and Android's `NsdManager` share one source rather than
writing it twice.

## Who may raise a beacon

An address places a device and says nothing about what wrote the request. A page
open in a browser on that network arrives from the very same address as the
television beside it, and so does any program running there. Announcing hands
back a secret that redeems an account the moment somebody grants the row, and
the row carries whatever name the announcer chose. So reach lists a beacon, and
never grants one on its own.

The beacon routes still turn away what they can: a page on the open web is
refused outright, at the preflight before the announce is ever sent. Admitted
are no `Origin` at all, which is what every native app sends; a shell loaded off
the device it runs on, which carries its own scheme (`file://`,
or the `tauri://localhost` of KROMA for desktop up to 0.1.41); this machine or this network; KROMA's hosted television
client; `null`, which a current engine reports for a document loaded off the
device (a packaged Samsung or LG app) and which any page on the web also gets by
sandboxing an iframe; and whatever the operator named in
`KROMA_ALLOWED_ORIGINS` (see
[server/README.md](../server/README.md#which-browsers-are-answered)).

None of those says what wrote the request: a program sends whichever `Origin` it
likes, or none. The room does. A television has a screen and a phantom has none,
so every beacon is announced and listed with `confirmRequired`, and granting it
asks for the `check` string the television is already printing on its own
screen. That is Quick Connect's guarantee, kept inside the list instead of
replacing it.

What it costs the person is five characters typed once. What it costs a program
or a page raising a phantom is the whole attempt. The person types what their
own television shows, which the phantom never sees, and a guess at another
television's check is one of 32^5, 33,554,432 strings. Three wrong answers burn the
beacon (its handle stops existing, and the television starts over), and the
announce route is capped per address, so nobody can keep raising fresh beacons
in the hope that one of them is confirmed by mistake.

An operator who would rather trade the confirmation away for one origin names
it, and takes on everything that can wear it:

```bash
KROMA_ALLOWED_ORIGINS=null
```

Named, an origin is placed like any other name: its beacons carry no
`confirmRequired`, and a tap alone grants them. A request with no `Origin` at
all cannot be named.

## Why Tizen and webOS stop at the server

Not because it is impossible. Because it costs more than it buys.

A sandboxed television web app cannot bind a socket or publish a DNS-SD record,
so the only route is the vendor's own multiscreen stack: Samsung's Smart View /
MSF, or LG's Connect SDK. Both would mean a **telephone-side** integration per
vendor, a discovery mechanism neither shares with the other, and a protocol
implementation for each.

Weighed against that, what it would buy is narrow. The beacon already goes up at
the server and the grant already travels through it, so being heard on the link
would only settle reach in the homes where the two addresses disagree, and the
check string would still be typed. And Samsung's own Smart View documentation
still describes device support through 2017 models, which is not a stack to
build a sign-in path on without a television in hand to test against.

If it is ever worth revisiting, the shape is already there: Samsung's and LG's
stacks are launch-an-app-and-open-a-channel, not DNS-SD, so they would implement
`TvDiscoverySource` directly rather than `LanDiscoveryBridge`. That is precisely
why the port is the abstraction and the bridge is not.
