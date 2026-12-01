//! A point's typed contract at run time: what [`contract!`](crate::contract)
//! generates stands on these. A provider answers a point with [`Routes`], a
//! consumer calls one through a [`Peer`], and both read and write the same
//! envelope for each method.

mod envelope;
mod hosted;
mod method;
mod peer;
mod peers;
mod routes;
mod unanswered;
pub mod wire;

pub use envelope::{BareEnvelope, BytesEnvelope, Encoding, Envelope, ResultEnvelope};
pub use hosted::Hosted;
pub use method::{Contract, Example, Method, MethodInfo};
pub use peer::Peer;
pub use peers::Peers;
pub use routes::Routes;
pub use unanswered::Unanswered;
pub use wire::Empty;

const UNSERVED: &str = "point.unserved";

/// What a provider answers for an optional method it does not serve: a `404`,
/// which its consumer reads as [`Unanswered::Unserved`].
pub fn unserved() -> crate::Error {
    crate::Error::not_found(UNSERVED)
}

fn is_unserved(error: &crate::Error) -> bool {
    error.key() == UNSERVED
}
