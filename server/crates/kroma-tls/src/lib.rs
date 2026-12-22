//! What whoever connects over HTTPS is shown: the self-signed certificate this
//! server made for the house, and, to the internet, one a public authority
//! signed for its own public address or for the name a relay leads to it by.

mod acceptor;
mod authority;
mod kept;
mod keeper;
mod private;
mod provider;
mod self_signed;
mod shown;
mod subject;

pub use acceptor::{ByPeer, for_the_internet};
pub use authority::{Authority, Herald, LETS_ENCRYPT, PURPOSE};
pub use keeper::{Keeper, Standing};
pub use provider::install_crypto_provider;
pub use self_signed::{CertPaths, ensure_self_signed, https_addr};
pub use shown::Shown;
pub use subject::{HostName, Subject};

#[cfg(test)]
mod testing;
