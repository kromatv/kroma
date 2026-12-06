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
| Built-in HTTPS listener (`server/src/tls.rs`) | rustls on aws-lc-rs | Yes: X25519MLKEM768 with every client that offers it (Chrome 131+, Firefox 132+, Safari 26), X25519 otherwise |
| Server's reqwest clients (registries, artwork, metadata) and SMTP (lettre) | the same rustls provider | Yes: X25519MLKEM768 offered first |
| Server's curl transport (`kroma-http`) | the system's curl and its TLS library | Docker: yes (Debian 13, OpenSSL 3.5). Synology: whatever DSM's curl offers |
| KROMA Link (`tv.kroma.remote`) | cloudflared to Cloudflare's edge, the browser to the edge | Yes on both legs with a current browser: cloudflared and Cloudflare use X25519MLKEM768 by default |
| Your own reverse proxy | its TLS library | Depends on it (Caddy 2.10+, nginx on OpenSSL 3.5+: yes) |
| Direct connection on the LAN (`docs/direct-connection.md`) | plain HTTP | No TLS at all |
| VPN module | WireGuard (X25519) through wireproxy | No, unless the imported config carries a `PresharedKey`, which the module keeps and which protects the tunnel. Configs the module makes for Mullvad carry none |
| Web Push payloads (`kroma-push`) | ECDH P-256 and AES-128-GCM (RFC 8291) | No: fixed by the Web Push standard |
| Android TV pairing (`packages/installer`) | SPAKE2 over P-256, then TLS | No: fixed by adb |

A new TLS endpoint or client in the server uses the process-wide provider that
`tls::install_crypto_provider` installs at boot, never a config built on ring,
which has no ML-KEM.

## Signatures

| What | Algorithm | Who decides |
| --- | --- | --- |
| Module artifacts | Ed25519 author signature, key pinned on first install | KROMA. The `ed25519-` prefix of the key leaves room for another algorithm |
| Self-signed HTTPS certificate | ECDSA P-256 (rcgen) | Browsers, which accept no ML-DSA certificate yet |
| Passkeys | ES256, RS256 or EdDSA | The authenticator |
| SSO ID tokens | RS256 or ES256 | The identity provider |
| APNs, FCM and VAPID tokens | ES256, RS256 | Apple, Google, RFC 8292 |
| Mail relay identity | ECDSA P-256, one key per server | KROMA (`packages/mail-relay`) |
| Desktop updates | minisign (Ed25519) | Tauri's updater |
| Synology self-update | SHA-256 from the release listing, fetched over HTTPS | Rests on TLS and the web's certificate authorities |
| Tizen packages | RSA author and distributor certificates | Samsung |

## Symmetric keys and hashes

All of these are safe against a quantum computer as they are:

- passwords: PBKDF2-HMAC-SHA256, 600,000 iterations;
- sessions and access tokens: 32 random bytes, stored as their SHA-256;
- media tickets and remote artwork URLs: HMAC-SHA256;
- encrypted backups: a PBKDF2 key and ChaCha20-Poly1305;
- relay grants (`packages/relay-grant`): HKDF-SHA256 and AES-256-GCM;
- the integrity of downloads, modules and migrations: SHA-256.
