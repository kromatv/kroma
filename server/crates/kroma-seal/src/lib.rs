//! What a relay carries for this server without being able to read it.
//!
//! A client offers an X-Wing public key (X25519 and ML-KEM-768 together), the
//! server answers with a ciphertext, and both ends hold one AES-256 key from
//! then on. The clients' half is `packages/seal`; `packages/seal/vectors.json`
//! holds both to the same bytes. The rule that every relay follows is in
//! `docs/cryptography.md`. A server and a KROMA+ relay agree on a secret with
//! [`xwing`] too, and seal with it on their own (`kroma-tunnel`).

mod agree;
mod key;
pub mod xwing;

pub use agree::{agree, Agreement, Channel};
pub use key::{sealed_len, SealKey};

use anyhow::{Context, Result};
use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use base64::Engine;

fn encode(bytes: impl AsRef<[u8]>) -> String {
    URL_SAFE_NO_PAD.encode(bytes)
}

fn decode(text: &str) -> Result<Vec<u8>> {
    URL_SAFE_NO_PAD.decode(text).context("invalid base64url")
}

#[cfg(any(test, feature = "testing"))]
pub mod testing;
#[cfg(test)]
mod vectors;
