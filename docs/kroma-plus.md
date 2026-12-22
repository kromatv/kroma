# KROMA+

KROMA+ is a yearly licence for KROMA's hosted relay, which reaches a server that
cannot be reached directly from outside. Everything in the server, the direct
connection included, stays free and stays open source.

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
- The licence service learns how many accounts a server has, as a number, and
  how many bytes a day went through the relay. It never learns who they are or
  the address anybody connects from, because a relay's report has no field for
  either.
- The payment provider holds the buyer's name, address and card. The licence
  service keeps the provider's subscription id and nothing else about the buyer.

## Signatures

Every signature is Ed25519, written in base64url without padding, over one
message: the text `kroma-identity/1`, the purpose, then each part, each of them
preceded by its length in bytes as a 4-byte big-endian number.

| Purpose | Signed by | Parts |
| --- | --- | --- |
| `pass` | the licence service | the pass's payload |
| `plus` | a server | the payload of a request to the licence service |
| `name` | a server, and only its core | the payload of a request about its name |
| `relay` | a server | the relay's name, the relay's challenge |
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
  "relays": [{ "name": "<the relay's name>", "address": "<host>:443", "key": "<its public key>" }],
  "names": "https://plus.kroma.tv/v1/name"
}
```

`null` closes them. The relay's challenge is signed by the core alone, so a
module can neither answer one nor have one answered.

## The server's name

Before it asks for [a certificate](relay.md#the-certificate-of-a-servers-name),
the core sends `POST /v1/name` with `{server, payload, signature}`. The payload is
the JSON text `{to, ts, account}`: the host it is sent to, the time in unix
seconds, and the URL of the account the certificate will be asked from. The
answer is `{host, wait}`, where `wait` is how many seconds to leave before the
authorities can be sure to read the records.

## The pass

`v1.<payload>.<signature>`, the payload being JSON in base64url:

| Field | Meaning |
| --- | --- |
| `lic` | the licence, a random id |
| `srv` | the public key of the one server it is for |
| `iat`, `exp` | when it was made and when it ends, in unix seconds, a day apart |
| `bps` | the most bits a second the relay carries for it, `null` for no limit |

The server asks for a new one when half its life is gone. A relay checks a pass
with the public keys it holds and asks nobody, so opening a connection costs no
round trip, and the licence service can be down for half a day before anyone
loses the relay.

A pass is not a secret worth stealing. When a server connects, the relay sends
it a random challenge and lets it in only if the answer is signed by `srv` over
the relay's own name and that challenge. [The relay](relay.md) has the rest of
that conversation.

## The traffic report

Every minute, a relay sends `POST /v1/relay/usage` with
`{relay, payload, signature}`. The payload is the JSON text
`{batch, ts, usage: [{lic, bytes}]}`, where `bytes` is what the relay sent out
for that licence, in both directions together, since the last report. A `batch`
sent twice is counted once.

The answer is `{limits: [{lic, bps, blocked}]}`, one entry for each licence in
the report. The relay applies it to the connections already open, so a licence
is slowed down or stopped within a minute. When a report gets no answer, the
relay keeps the last limits it had and sends that same batch again, because the
first one may have been counted.

A connection that goes straight to the server does not pass through a relay and
is never counted.
