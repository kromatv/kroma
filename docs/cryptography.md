# Cryptography

Every place KROMA uses cryptography, what a large quantum computer would do to
it, and where each one stands on the way to post-quantum algorithms.

## What a quantum computer threatens

Shor's algorithm, on a quantum computer far larger than any built so far,
breaks every public-key algorithm in use today: RSA, and elliptic curves
(ECDH, X25519, ECDSA, Ed25519). No such computer exists, and none of these has
been broken. NIST IR 8547 deprecates them after 2030 and disallows them after
2035.

The two kinds of public-key use do not carry the same risk:

- **Key exchange** is exposed today. Traffic recorded now can be decrypted once
  such a computer exists ("harvest now, decrypt later"), so it moves first, to
  a hybrid: ML-KEM (FIPS 203) alongside X25519, safe as long as either holds.
- **Signatures** can only be forged once such a computer exists. A signature
  checked today stays valid. They move when the other side accepts ML-DSA
  (FIPS 204), and nothing is lost by waiting for that.

Grover's algorithm only halves the strength of symmetric keys and hashes, so
256-bit keys and SHA-256 stay safe.

## Key exchange

| Where | How | Post-quantum |
| --- | --- | --- |
| Built-in HTTPS listener (`server/crates/kroma-tls`), at home and at the public address | rustls on aws-lc-rs | Yes: X25519MLKEM768 with every client that offers it (Chrome 131+, Firefox 132+, Safari 26), X25519 or P-256 otherwise. P-384 is not offered: rustls would ask for it before X25519, and a client that has it sends no share of it, so each connection would start with a round trip more |
| Server's reqwest clients (registries, artwork, metadata) and SMTP (lettre) | the same rustls provider | Yes: X25519MLKEM768 offered first |
| Server's curl transport (`kroma-http`) | the system's curl and its TLS library | Docker: yes (Debian 13, OpenSSL 3.5). Synology: whatever DSM's curl offers |
| KROMA Link (`tv.kroma.remote`) | cloudflared to Cloudflare's edge, the browser to the edge | Yes on both legs with a current browser: cloudflared and Cloudflare use X25519MLKEM768 by default |
| Your own reverse proxy | its TLS library | Depends on it (Caddy 2.10+, nginx on OpenSSL 3.5+: yes) |
| Direct connection on the LAN (`docs/direct-connection.md`) | plain HTTP | No TLS at all |
| VPN module | WireGuard (X25519) through wireproxy | No, unless the imported config carries a `PresharedKey`, which the module keeps and which protects the tunnel. Configs the module makes for Mullvad carry none |
| Web Push payloads (`kroma-push`) | ECDH P-256 and AES-128-GCM (RFC 8291) | No: fixed by the Web Push standard. A sealed notification inside one is |
| Android TV pairing (`packages/installer`) | SPAKE2 over P-256, then TLS | No: fixed by adb |
| Sealed notifications (`kroma-seal`, `packages/seal`) | X-Wing: X25519 and ML-KEM-768 together | Yes |
| What a server and a KROMA+ relay say to each other (`kroma-tunnel`) | X-Wing, with a key made for each connection | Yes, with a relay that seals. A server from before that says it in the open |
| Voices and faces while watching together (`packages/core/src/together/call`) | WebRTC, from device to device: DTLS makes the keys of SRTP, with ML-KEM-768 and X25519 together where both ends have it | Yes between Chromium browsers from version 150, and asked for by the phone app. No with Safari, which has it off, and then X25519 alone |

A new TLS endpoint or client in the server uses the process-wide provider that
`kroma_tls::install_crypto_provider` installs at boot, never a config built on ring,
which has no ML-KEM.

## Relays

A relay is any server between a KROMA server and its people that neither of them
runs. Encryption on the way in and on the way out does not hide anything from
the relay itself, so what matters is what it can read.

| Relay | What it can read |
| --- | --- |
| `push.kroma.tv`, then Apple or Google | A sealed notification: its random id, its urgency, its size to the nearest 256 bytes, and which phone it goes to. From a phone whose app is too old to open one: the whole notification |
| The push service of the browser (Google, Mozilla, Apple) | The same. An unsealed one is still encrypted, by RFC 8291, but not against a quantum computer |
| `mail.kroma.tv`, then the recipient's mail provider | The whole mail. A mailbox opens nothing we could seal, so a mail never carries a password or the code a reset asks for, and the link in one works once, for a limited time |
| Cloudflare, under KROMA Link and every tunnel | Everything: it ends the TLS connection of the browser and opens another one to the server. A direct HTTPS connection avoids it |
| The KROMA+ relay ([the relay](relay.md)) | Which server a visitor asks for, their address and how many bytes went by. The TLS session ends in the server, and the relay has no key for it. What the two say before it is [sealed from anyone on the way](relay.md#what-the-two-say-to-each-other) |
| `stats.kroma.tv` | What it is sent. It is the recipient, not a relay |

### Voices and faces

People who watch together hear and see each other from device to device, through
no relay. A connection that finds no direct path is not made, rather than sent
through one. Every packet is encrypted by the device that records it and opened
by the one that plays it, with keys that exist on those two alone.

The two devices choose how they agree on those keys, and a web page has no say
in it. Chromium has offered X25519 and ML-KEM-768 together since version 150, and
the handshake of a call between two Chrome 158 shows them taking it. Firefox's
source has it on too, not yet seen in a call here. The phone app asks its own
engine for it before the first call (`packages/room-call`), not
yet seen between real phones. A pair where one end lacks it falls back to X25519
alone.

The server passes on the messages that set a connection up. They hold the
addresses of the two devices and the SHA-256 of the certificate each one made for
that connection. So the server, and a tunnel in front of it, learn who is in a
call with whom and from which addresses, and nothing they carry opens what is
said or shown.

What rests on them is that they pass those messages on unchanged. A server that
swaps both certificates for its own could stand between the two devices. A call
trusts the server as the web page and the sign-in do, since both come from it,
and a direct HTTPS connection leaves nobody else to trust.

### How a notification is sealed

1. The app makes a key pair from 32 random bytes and sends the public key, its
   offer, with its push registration. The key pair is X-Wing
   (draft-connolly-cfrg-xwing-kem): an X25519 and an ML-KEM-768 one, whose
   secret stays safe as long as either algorithm holds.
2. The server answers with a ciphertext. Both ends now hold the same secret, and
   HKDF-SHA256 (salt `kroma.seal.v1`, info `push`) turns it into an AES-256 key
   and its 8-byte id. The key pair is forgotten.
3. Every notification to that app travels as `v1.<key id>.<nonce, ciphertext and
   tag>`, in base64url, sealed with AES-256-GCM. The part before the last dot is
   the additional data. The JSON is padded with spaces to a multiple of 256
   bytes first.
4. The app opens it on the device, before it is shown. The code that does runs
   while the app is closed, so the keys are kept where it can read them: the
   browser's cache storage for the web client's service worker, a keychain group
   for the iPhone's notification service extension, a file outside the backups
   for Android's messaging service (`clients/mobile/modules/push-seal`).
5. One that cannot be opened is shown as "New notification", in the reader's
   language. An iPhone does so whenever it does not run the extension, as before
   the first unlock after a restart, when the keys cannot be read either. The
   text is `push.unopened` in the core catalogs, `Localizable.xcstrings` on the
   iPhone and `strings.xml` on Android.

The offer and the answer go between the app and its server only, never through a
relay. `packages/seal/vectors.json` holds the Rust and the TypeScript side to
the same bytes, and to the published X-Wing vector.

A server never sends a notification in the clear to a device it holds a key for.
One too long to fit loses its picture and then the end of its text, and one that
still does not fit fails.

### A new relay

- It carries bytes it cannot read. Either it passes a TLS connection on without
  ending it, or what it carries is sealed with `kroma-seal` on the server and
  `packages/seal` in the client.
- It gets a channel of its own in both (`Channel` and `SealChannel`), so a key
  agreed for one relay opens nothing on another.
- The two ends agree on the key without it, over the connection they already
  have.
- What it has to see (an address, a size, a time) is listed in the table above,
  in the pull request that adds it.
- If the far end can open nothing, as with mail, the table says so, and what is
  sent carries no secret.

## Signatures

| What | Algorithm | Who decides |
| --- | --- | --- |
| Module artifacts | Ed25519 author signature, key pinned on first install, per registry when it is added, and to KROMA's own keys for the official modules | KROMA. The `ed25519-` prefix of the key leaves room for another algorithm |
| Self-signed HTTPS certificate | ECDSA P-256 (rcgen) | Browsers, which accept no ML-DSA certificate yet |
| Certificate of the public address, and the account that asks for it | ECDSA P-256 keys (instant-acme on aws-lc-rs) | Let's Encrypt, which signs no ML-DSA certificate yet. A certificate lives about six days |
| Certificate of the name a KROMA+ relay leads to, and an account of its own | The same | The same. It lives 90 days, and the name's DNS record says no other account may have one |
| Passkeys | ES256, RS256 or EdDSA | The authenticator |
| SSO ID tokens | RS256 or ES256 | The identity provider |
| APNs, FCM and VAPID tokens | ES256, RS256 | Apple, Google, RFC 8292 |
| Mail relay identity | ECDSA P-256, one key per server | KROMA (`packages/mail-relay`) |
| KROMA+ passes, requests about a name, relay challenges, the keys a relay agrees on, introductions and traffic reports ([KROMA+](kroma-plus.md#signatures)) | Ed25519. A pass lives a day, so one forged later opens nothing | KROMA (`kroma-pass`) |
| Sign-in to the KROMA+ operator's page | ECDSA P-256 passkeys (WebAuthn) | Phones and browsers, which offer no post-quantum passkey yet |
| Desktop updates | minisign (Ed25519) | Tauri's updater, and the native Windows and Mac apps, which read the same signatures (`@kromatv/react-native-webos`) |
| Synology self-update | SHA-256 from the release listing, fetched over HTTPS | Rests on TLS and the web's certificate authorities |
| Tizen packages | RSA author and distributor certificates | Samsung |

## Symmetric keys and hashes

All of these are safe against a quantum computer as they are:

- passwords: PBKDF2-HMAC-SHA256, 600,000 iterations;
- sessions and access tokens: 32 random bytes, stored as their SHA-256;
- media tickets, remote artwork URLs and the pictures of a module in the Store:
  HMAC-SHA256;
- the KROMA+ operator's sessions: a relay grant's sealing;
- what the payment provider announces to the KROMA+ licence service: HMAC-SHA256;
- encrypted backups: a PBKDF2 key and ChaCha20-Poly1305;
- relay grants (`packages/relay-grant`): HKDF-SHA256 and AES-256-GCM;
- voices and faces: SRTP, whose AES-128 the browsers and WebRTC choose. Grover's
  algorithm leaves it far out of reach too;
- sealed notifications: HKDF-SHA256 and AES-256-GCM;
- what a server and a KROMA+ relay say to each other: the same, with a key for each
  direction and a numbered nonce;
- the integrity of downloads, modules and migrations: SHA-256.
