//! Who may use the KROMA+ relay, and what a relay says went through it.
//!
//! plus.kroma.tv signs a pass that names a licence and the one server it is
//! for. A relay checks it on its own, then has the server prove it holds that
//! key. Nothing here names a person, a title or an address. `vectors.json`
//! holds the licence service to the same bytes, and `docs/kroma-plus.md`
//! describes the whole.

mod identity;
mod message;
mod pass;
mod usage;

pub use identity::{Identity, PublicKey};
pub use message::Purpose;
pub use pass::Pass;
pub use usage::{Limit, Limits, Report, SignedReport, Used};

use anyhow::{Context, Result};
use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use base64::Engine;

fn encode(bytes: impl AsRef<[u8]>) -> String {
    URL_SAFE_NO_PAD.encode(bytes)
}

fn decode(text: &str) -> Result<Vec<u8>> {
    URL_SAFE_NO_PAD.decode(text).context("invalid base64url")
}

#[cfg(test)]
mod vectors;
