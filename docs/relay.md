# The relay

The relay brings a visitor to a server that nobody can reach from outside: one
behind a router that opens no port, or behind a provider that shares one address
between many homes. It is what a [KROMA+](kroma-plus.md) licence pays for. A
client that can reach its server directly does so and never uses it
([direct connection](direct-connection.md)).

It carries bytes it cannot read. The TLS session runs from the visitor's app to
the server, and the relay has no key for it.

| Part | Where |
| --- | --- |
| The relay itself, a program for Linux | `server/crates/kroma-relay` |
| What a server does to be reached through one | `server/crates/kroma-tunnel` |
| Where the server starts it, answers its visitors and looks after its certificate | `server/src/boot/relay` |
| Passes, challenges and reports | `server/crates/kroma-pass` |

## How a visitor reaches a server

There is one kind of connection and no control channel. A server keeps eight
connections open to the relay, each one ready for a visitor. When one is used,
the server opens another.

1. **The server connects**, and the two [agree on keys](#what-the-two-say-to-each-other)
   for this connection. The server shows its pass and signs a challenge with its own
   key. The relay checks both and answers one byte: welcome, or why not.
2. **A visitor connects** to `<name>.<zone>`, on the same port. The first message
   of a TLS session names the host it is for in the clear, so the relay reads
   the name there and answers nothing. A name nobody holds gets the TLS alert
   `unrecognized_name`.
3. **The relay introduces the visitor** on one of the server's waiting
   connections: the address they come from and the bytes they already sent, sealed
   for that connection and signed with the relay's key.
4. **The kernel copies the rest.** The relay moves bytes from one socket to the
   other with `splice(2)`, through a pipe, without ever taking them into its own
   memory. A question and its answer pass as they come. Once one side streams,
   its bytes are left to gather for 4 ms at most, so that the relay is not woken
   for every packet of a film.

The visitor waits for no round trip between the relay and the server, because
the connection is already there.

A small answer shares its connection with the film that plays. The server and the relay
each write at most 128 KB more than the line has taken, instead of the 4 MB the system
would hold, so that answer goes out after the next piece of the film and not after
seconds of it. On a line of 20 Mb/s it takes 0.55 s instead of 2.8 s.

The relay also lets a server run no further ahead than its visitor's line needs: what
the line takes in two round trips to the server, at the speed it kept for half a second,
and never less than about 200 KB. The system goes by the fastest moment of a line
instead, and a far one was found with 2.4 MB waiting, more than a second of film.

### What the two say to each other

Before a visitor's bytes come, everything on a server's connection is sealed. It takes
as many round trips as it did in the open.

1. The server sends `KROMA/T2` and an offer: the public half of an X-Wing key (X25519
   and ML-KEM-768 together) that it made for this connection.
2. The relay answers the offer. Both ends now hold one secret. HKDF-SHA256 (salt
   `kroma.tunnel.v2`), over the hash of all that went by, makes an AES-256 key for each
   direction out of it, and the challenge, which is the nonce of the connection too. The
   relay signs its name and the challenge with the key the server knows it by, and that
   signature is the first sealed message.
3. The server checks the signature. A stranger in the relay's place is shown nothing
   but the offer. Then it sends its pass and its own signature of the same challenge.
4. The verdict, and later the introduction, come back the same way.

Each message is numbered by its nonce, and padded with zeroes to a multiple of 256
bytes. Neither end keeps the secret, so a relay's key that is stolen one day opens
nothing that was recorded before.

A server seals when the relay's entry in its [setting](kroma-plus.md#the-servers-key)
says `sealed`, and then never tries in the open, so nobody on the way can make it. A
server from before that sends `KROMA/T1`, a random nonce and its pass as they are, and
signs a random challenge the relay sends back. The relay takes both.

Somebody on the way still sees the addresses of the server and of the relay, when bytes
go by and how many. Between the visitor and the relay, they see the name the visitor asks
for, as with every site.

### The name of a server

A server's name is the first 20 letters, in base32, of the SHA-256 of its public
key. It is not chosen and cannot be taken: a server gets the name of the key it
proves it holds.

A server can have a name its owner chose besides that one. The licence service
writes it in the server's pass, under `hosts`, so a relay takes no server's word
for a name. When two passes give the same name, it goes with the one made last.

## On the server

The server follows the setting [`remoteRelay`](kroma-plus.md#the-servers-key),
which holds a pass, a zone and one relay or more. A change is taken up within a
second: a relay that stays keeps its connections, and `null` closes them all and
sends the visitors away.

A visitor is answered by the same pages and API as on every other port, with
their own address as the relay saw it, so the limits on sign-in attempts and the
quality away from home work as they do anywhere else. An address that is not a
public one is refused, because one from inside the house opens more, and a relay
could make it up. The [direct route](direct-connection.md) never answers its
proof through a relay, so a client cannot mistake the long way for the short one.

While there are relays in more than one place, the setting has one relay of each
under `measure`. The server then connects to each of them five times, when that
list changes and every six hours after that, and tells the licence service the
middle time of each. The licence service has it go through the relays of the
fastest place, by [its own rules](kroma-plus.md#what-a-server-asks).

The connections to a relay pass the [network rules](setup/network.md) under the
purpose `relay`, and the journal shows them.

`GET /api/admin/network/relay` (`settings.manage`) says where it stands, with the
`address` and, when something is wrong, `why`:

| `state` | Meaning |
| --- | --- |
| `off` | the server is given no relay |
| `connecting` | the relay has not answered yet |
| `refused` | the relay said no: `pass`, `key`, `blocked` or `full` |
| `unreachable` | the relay is not there |
| `unsigned` | connected, with no certificate to show yet |
| `connected` | visitors are answered at `address` |

`takesNames` says that the server goes by a name its owner chose. A server that does
not say it only knows the one its key gives it. `domain` is the
[domain its owner attached](kroma-plus.md#a-domain-of-their-own), `null` for none:
its `address`, whether its certificate is `signed`, and `why` not after a try that
failed. A server that does not say it takes none.

## The certificate of a server's name

A visitor has to be able to check who they reached, so the server gets a
certificate for its own name, by itself: it asks Let's Encrypt from an account of
its own, and the authority checks the name by connecting to it (`tls-alpn-01`),
through the relay like any visitor. The key is made on the server and stays
there. Until the certificate is there, every visitor is refused.

That check alone would let whoever runs a relay pass it in the server's place. So
the server first tells the licence service which account is its own, under a
signature only the core can make, and the service publishes it in the DNS record
that says who may have a certificate signed for the name
([CAA, RFC 8657](https://www.rfc-editor.org/rfc/rfc8657)). An authority signs
for no other account, and for no name of the zone that has no such record.

A certificate is renewed after 30 days and lives for 90. A failure is tried again
after 15 minutes, then twice as long each time, up to 6 hours. The account and
the certificate are in the data folder, in `tls/relay`, readable by the server
alone.

A domain its owner attached has a certificate of its own, in `tls/relay/domain`, asked
for from the same account: the domain leads to the server's name in the DNS, so an
authority reads the record of that name for it. A visitor is shown the certificate of
the name they ask for, and the server's name goes on answering when the domain fails.
Whoever asks for a name the server gave up gets no session: its certificate would tell
them the new one.

## What the relay learns

It reads the server's name, the visitor's address, the licence id and the number
of bytes. It has them in memory for as long as the connection lives. It writes
none of them down: its only file is its own key, and its log has no address and
no name.

The [traffic report](kroma-plus.md#the-traffic-report) it sends each minute has a
licence id and a byte count, and nothing else.

What a dishonest relay, or anyone on the way, could try:

| Attempt | Why it fails |
| --- | --- |
| Read or change what is carried | TLS ends in the server, with a key that never leaves it |
| Pretend to be the server | It has no certificate for the name |
| On the way: read which server or licence it is, or who comes to it | [All of it is sealed](#what-the-two-say-to-each-other) from the server to the relay |
| On the way: pretend to be the relay | It cannot sign what the server's connection was opened with |
| Have a certificate signed for the name | The name's DNS record names the one account that may, and the relay has no hand in the records |
| On the way: put another address on a visitor, or send other bytes under theirs | The introduction is signed, for one connection |
| As the relay: say a visitor is a device of the house | An address inside the house is refused. The house's public address is believed, as it is from anyone who shares it, and opens [nothing by itself](tv-pairing.md#what-the-same-network-means) |
| Reuse a server's proof on another relay | The signature covers the name of the relay it was made for |
| Take a server's place with a stolen pass | The pass is worth nothing without the key it names |

## Limits

- **By licence.** The licence service answers each report with a speed and
  whether the licence is blocked. A blocked licence loses its open connections at
  once. A speed is shared by all the connections of that licence, whatever their
  number.
- **By address.** One address holds 512 connections at most, and the relay 20,000
  in all. An IPv6 home counts as one address.
- **By server.** 32 connections wait at most, and 2,000 visitors are there at once,
  so no server takes the places of the others. Of those 2,000, one address holds
  256 at most.
- **When all places are taken.** A newcomer still gets in, to the relay and to a
  server. The network that holds the most places gives up its newest one, unless
  the newcomer's would then hold as many as it does. For this, a network is the 256 IPv4
  addresses that share their first three numbers, or an IPv6 /48. So a flood from a
  few networks takes places from itself. A large, distributed flood is for the
  network in front of the relay to turn away, not for the relay.
- **By time.** A connection has 10 seconds to say what it is. A visitor waits 5
  seconds for a server that has no connection ready. A visitor the relay has
  brought to a server has 10 seconds to say something of their own; one that never
  does is let go, so an open connection that carries nothing holds no place. No
  time runs for a visitor that has spoken once, however quiet they fall after, so
  a paused film and an open event socket stay.

## What it costs to run

Measured on 2026-12-22 on a rented machine with 4 shared cores, from a house on
another network, with a certificate of Let's Encrypt's test authority:

| What | Result |
| --- | --- |
| One film as fast as it goes | 250 to 500 Mb/s |
| Processor, for each gigabyte carried | 1.2 s |
| One film at 20 Mb/s | 0.5 % of one core |
| First byte for a new visitor | 0.18 s |
| Memory | 5 MB |
| Back after the relay restarts | 2.4 s |

And over the loopback of a 4-core machine, where the network costs nothing:

| What | Result |
| --- | --- |
| One film as fast as it goes | 15.9 Gb/s |
| Added to a round trip | 0.04 ms |
| Added to the opening of a connection | 0.3 ms |
| Memory, for each quiet visitor | 7 KB |

The bill is the bandwidth: every byte comes in once and goes out once.

## Visitors far away

A visitor on the other side of the world is 300 ms from a relay, and often on Wi-Fi. A
Wi-Fi card that leaves its channel for 50 to 120 ms loses most of what arrives meanwhile. The
kernel's BBR takes that for a full line, or for one with a speed limit, and needs several
round trips of 300 ms to go faster again. When the next absence comes before that, the film
stays slow for good.

`kroma_far` is that same BBR with five things changed, for the connections of the relay
alone:

- it starts with 32 packets instead of 10, which saves a round trip or two;
- a loss with no queue before it ends neither the start nor the speed that was reached;
- the window stays as it was while a loss is repaired, and comes back after a timeout;
- what is sent again is spread over half a round trip, so that one absence of the radio
  does not take the whole repair;
- the share of time the radio is away is measured, and the speed made up for it, by half
  at most.

It is a small BPF program, `far/kroma_far.bpf.c`, that calls the kernel's own BBR. The kernel
checks it before it runs, and it can touch nothing but the connections that use it. The
unit `kroma-relay-far` loads it before the relay starts, and the relay asks for it on the
port it listens on. On a kernel that refuses it, visitors get the kernel's BBR and the
relay runs as before.

Measured from a laptop on Wi-Fi, 300 ms from the machine that sends, one connection at a
time, in turns, minutes apart:

| Version | Streams | BBR | `kroma_far` |
| --- | --- | --- | --- |
| The first one, without the last two changes | 3 of 14 s each | 5.2 Mb/s | 15.0 Mb/s |
| This one | 7 of 10 s each | 3.3 Mb/s | 16.0 Mb/s |

The line changes a lot from one minute to the next: single streams of `kroma_far` went from
1.0 to 28.2 Mb/s, and BBR won one of the seven pairs. In an emulator, at the same distance, it
is no slower than BBR on other lines either:

| Line | BBR | `kroma_far` |
| --- | --- | --- |
| Nothing lost, 40 Mb/s | 29.1 Mb/s | 33.8 Mb/s |
| 2 % lost at random | 20.8 Mb/s | 24.0 Mb/s |
| A short queue | 18.1 Mb/s | 18.3 Mb/s |
| Limited to 8 Mb/s, the rest dropped | 7.2 Mb/s | 7.9 Mb/s |

To do without it, disable it and install the relay again, which leaves it disabled from
then on:

```bash
sudo systemctl disable --now kroma-relay-far
sudo kroma-relay/install.sh
```

How fast one connection goes also depends on how much may be on its way at once. The kernel
stops at 4 MB, repairs and its own notes included, so `deploy/90-kroma-relay.conf` raises that
to 16 MB. The relay itself, with a server 15 ms away, in an emulator:

| Line to the visitor | One connection, 4 MB | 16 MB | Four connections, 16 MB |
| --- | --- | --- | --- |
| 200 Mb/s, 300 ms, 1 packet in 10,000 lost | 74 Mb/s | 96 Mb/s | 159 Mb/s |
| 100 Mb/s, 420 ms, away for 80 ms every 2 s | 33 Mb/s | 39 Mb/s | 80 Mb/s |
| 50 Mb/s, 300 ms, away for 80 ms every 0.5 s | 30 Mb/s | 32 Mb/s | 41 Mb/s |

Past that it is the visitor's own window that holds one connection back.

## Run one

It needs a Linux machine with a public address and port 443 free. When a web
server on that machine wants the port too, the two
[share it](#share-the-port-with-a-web-server).

1. Write `/etc/kroma-relay.env`:

   ```bash
   KROMA_RELAY_NAME=<the name servers know it by>
   KROMA_RELAY_ZONE=<the domain the servers' names are under>
   KROMA_RELAY_ISSUERS=<the licence service's public key>
   KROMA_RELAY_REPORTS=<where it sends its traffic reports>
   ```

2. On Ubuntu 24.04, take the archive of a
   [`relay@` release](https://github.com/kromatv/kroma/releases?q=relay%40) and
   install it:

   ```bash
   tar -xJf kroma-relay-linux-x86_64.tar.xz
   sudo kroma-relay/install.sh
   ```

   The script makes the relay's user, copies the program, its units and the kernel's
   settings, and starts it. On another system, build the program first and put it beside
   the script:

   ```bash
   cd server
   cargo build --release --package kroma-relay
   cp target/release/kroma-relay crates/kroma-relay/deploy/
   crates/kroma-relay/far/build.sh crates/kroma-relay/deploy # optional: needs clang and libbpf-dev
   sudo crates/kroma-relay/deploy/install.sh
   ```

3. Read its public key in the log, `journalctl -u kroma-relay@blue`. The licence service
   needs it to believe the relay's reports, and the servers to believe its introductions.

| Variable | Default | What it sets |
| --- | --- | --- |
| `KROMA_RELAY_NAME` | none, required | the name a server's proof is made for |
| `KROMA_RELAY_ZONE` | none, required | the domain of the servers' names |
| `KROMA_RELAY_ISSUERS` | none, required | the keys passes are accepted from, separated by commas |
| `KROMA_RELAY_REPORTS` | nowhere | where the traffic of each licence is reported |
| `KROMA_RELAY_BESIDE` | none | the web servers that share the port, see below |
| `KROMA_RELAY_LISTEN` | `0.0.0.0:443` | the address and port |
| `KROMA_RELAY_KEY_FILE` | `/var/lib/kroma-relay/key` | its own key, made on the first start |
| `KROMA_RELAY_MOST` | `20000` | connections at once |
| `KROMA_RELAY_MOST_EACH` | `512` | connections from one address |
| `KROMA_RELAY_MOST_VISITORS` | `2000` | visitors one server has at once |
| `KROMA_RELAY_MOST_EACH_VISITOR` | `256` | of those, from one address |

The unit gives the program no right but to listen on port 443, and at most 40% of
the machine's memory. It sees no home folder and no device, writes in its own
folder alone, and may make no system call it does not need.

### Share the port with a web server

The relay knows which host a visitor asks for, so a web server on the same
machine can have some of them. Name each host and where its server listens,
separated by commas:

```bash
KROMA_RELAY_BESIDE=demo.example.org=127.0.0.1:8443
```

The relay passes these visitors on as they are. It has no key for the session,
which the web server ends itself, with a certificate it can get by `tls-alpn-01`
through the same port. Their traffic is on no licence's account and has no speed
limit.

Every connection starts with one line of the
[PROXY protocol](https://www.haproxy.org/download/3.0/doc/proxy-protocol.txt),
version 1, which gives the visitor's address. The web server has to expect that
line, and to believe it from the relay's address alone.

### Update it without cutting a film

Install the new program the same way. The script starts it beside the one that runs,
`kroma-relay@green` beside `kroma-relay@blue` or the other way round, since two
instances may listen on the same port. When the new one fails to start, the old one
stays.

`systemctl start` returns once the new one listens, so the port is never left with
nobody. The script stops the old one right after: until then each of them gets a part
of the visitors, and the new one has no server yet. In its first 10 seconds a visitor
who comes before their server waits for it, for 5 seconds at most.

The old one takes nobody new, sends its servers to the new one a quarter of a
second later, and has an hour to finish what it carries.

A relay restarted on its own (`systemctl restart`, a reboot, or Ubuntu after an update of
a library it uses) has nobody to take its place, and nothing listens on the port until it
has stopped. It then waits 2 seconds instead of an hour, and cuts what it still carries.
