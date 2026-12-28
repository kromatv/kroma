//! Core data model, split by domain noun. These modules are pure data types
//! (serde) with no I/O dependencies the persistence layer lives in `kroma-db`.
//!
//! Everything is also re-exported flat at the crate root below, so downstream
//! crates can write `kroma_domain::MediaItem` regardless of which noun-module a
//! type lives in (and the server's `crate::model` barrel re-exports this).

pub mod accounts;
pub mod admin;
pub mod app_version;
pub mod avatars;
pub mod cast;
pub mod cast_wake;
pub mod crash;
pub mod flags;
pub mod import;
pub mod imports;
pub mod jobs;
pub mod library;
pub mod matching;
pub mod media;
pub mod metadata;
pub mod naming;
pub mod notifications;
pub mod people;
pub mod pipeline;
pub mod playback;
pub mod push;
pub mod releases;
pub mod reports;
pub mod requests;
pub mod section;
pub mod slug;
pub mod title_edit;
pub mod together;
pub mod watching;

// Flat re-export (mirrors the server's former `model.rs`). `flags`, `import`, `imports`,
// `naming`, `matching`, `people`, `slug` and `title_edit` are intentionally not globbed
// here; reach them via their module path.
pub use accounts::*;
pub use admin::*;
pub use app_version::*;
pub use avatars::*;
pub use cast::*;
pub use cast_wake::*;
pub use crash::*;
pub use jobs::*;
pub use library::*;
pub use media::*;
pub use metadata::*;
pub use notifications::*;
pub use pipeline::*;
pub use playback::*;
pub use push::*;
pub use releases::*;
pub use reports::*;
pub use requests::*;
pub use section::*;
pub mod setup;

pub mod ratings;
pub use ratings::{AgeRating, CountryRatings, written_ratings};
pub use ratings::{Ceiling, MaturityLevel, Weighed};
pub use ratings::TitleRule;
