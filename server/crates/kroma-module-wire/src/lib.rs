//! What crosses the seam between the host and a module as JSON: the account a
//! session resolves to, the notification a module raises and who it is for,
//! what the host answers a metadata lookup with, what it rules on an outbound
//! call, how a track inside a media file is described, the startup a module
//! asks the host to run once, the call a menu action makes, the request a
//! television makes on its own network for a module, and the spelling each
//! closed set travels as ([`spellings!`]). Serde and nothing else,
//! so a module links this and never the crates that give these types meaning.

mod accounts;
mod api;
mod audience;
mod lan;
mod lifecycle;
mod metadata;
mod network;
mod notifications;
mod spellings;
mod streams;
mod ui;

pub use accounts::*;
pub use api::*;
pub use audience::*;
pub use lan::*;
pub use lifecycle::*;
pub use metadata::*;
pub use network::*;
pub use notifications::*;
pub use streams::*;
pub use ui::*;
