//! What the HTTPS listener shows whoever connects: the self-signed certificate
//! this server made for the house, and, to the internet, one a public
//! authority signed for its own public address.

mod acceptor;
mod authority;
mod kept;
mod keeper;
mod private;
mod provider;
mod self_signed;
mod shown;

pub use acceptor::ByPeer;
pub use authority::{Authority, LETS_ENCRYPT, PURPOSE};
pub use keeper::{Keeper, Standing};
pub use provider::install_crypto_provider;
pub use self_signed::{CertPaths, ensure_self_signed, https_addr};
pub use shown::Shown;

#[cfg(test)]
mod testing;
