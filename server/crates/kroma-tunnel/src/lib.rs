//! The connections a server keeps open to a KROMA+ relay, and the visitors
//! that come through them.
//!
//! A server dials the relay a few times ahead, shows its pass and proves it
//! holds its key. When somebody connects to the server's name, the relay takes
//! one of those connections, says who it is for and from then on copies bytes
//! both ways. Those bytes are the visitor's TLS session with the server, which
//! the relay has no key for. What the two say before that is sealed, for a
//! relay that can. `docs/relay.md` describes the whole.

mod connector;
mod hello;
mod name;
mod seal;
mod socket;
mod text;
mod visit;

use aws_lc_rs::rand::{self, SystemRandom};

pub use connector::{Connector, Dial, Relay, Standing};
pub use hello::{Knock, Refusal, FIRST_BYTE};
pub use name::ServerName;
pub use socket::tune;
pub use visit::{Introduction, Visit};

/// Bytes nobody can predict, for one connection only.
pub type Nonce = [u8; 32];

fn nonce() -> std::io::Result<Nonce> {
    let made = rand::generate(&SystemRandom::new()).map(rand::Random::expose);
    made.map_err(|_| std::io::Error::other("no randomness from the system"))
}
