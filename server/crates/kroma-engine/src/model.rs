//! Core data model. The JSON shape here is a public contract web/TV clients
//! depend on it, so field names and casing must not drift.
//!
//! The types themselves now live in per-domain modules under [`crate::domain`];
//! this module re-exports them as a single flat namespace so existing
//! `crate::model::X` call sites keep resolving unchanged.

pub use crate::domain::accounts::*;
pub use crate::domain::admin::*;
pub use crate::domain::app_version::*;
pub use crate::domain::avatars::*;
pub use crate::domain::cast::*;
pub use crate::domain::cast_wake::*;
pub use crate::domain::crash::*;
pub use crate::domain::flags;
pub use crate::domain::import;
pub use crate::domain::imports;
pub use crate::domain::title_edit;
pub use crate::domain::together;
pub use crate::domain::jobs::*;
pub use crate::domain::library::*;
pub use crate::domain::media::*;
pub use crate::domain::metadata::*;
pub use crate::domain::notifications::*;
pub use crate::domain::pipeline::*;
pub use crate::domain::playback::*;
pub use crate::domain::push::*;
pub use crate::domain::releases::*;
pub use crate::domain::reports::*;
pub use crate::domain::requests::*;
pub use crate::domain::section::*;
pub use crate::domain::ratings::{
    countries as ratings_countries, AgeRating, Ceiling, CountryRatings, MaturityLevel, TitleRule,
};
pub use crate::domain::setup;
