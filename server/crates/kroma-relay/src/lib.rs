//! The KROMA+ relay.
//!
//! A visitor connects to `<server>.<zone>`; the relay reads which server that
//! is from the first bytes of the TLS session, which name it in the clear, and
//! joins the visitor to a connection that server keeps waiting. From then on
//! the kernel moves the bytes from one socket to the other. The TLS session
//! ends in the server, so the relay never holds a key for what it carries.
//!
//! It keeps nothing on disk but its own key, and logs no address and no name.
//! `docs/relay.md` describes the whole.
#![cfg(target_os = "linux")]

mod beside;
mod carry;
mod config;
mod crowd;
mod door;
mod flow;
mod licence;
mod option;
mod pipe;
mod rate;
mod report;
mod reserve;
mod roll;
mod sni;
#[cfg(test)]
mod test_support;
mod tunnel;
mod visitor;

pub use beside::Beside;
pub use config::Config;
pub use door::{Patience, Relay};
pub use report::Reporter;

fn now() -> u64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map_or(0, |since| since.as_secs())
}
