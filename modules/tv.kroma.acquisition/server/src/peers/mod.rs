//! The points this module calls, through the peers their contracts in
//! [`crate::points`] generate. It names no peer module: it asks the host for a
//! point and the host answers with whoever is running, so a provider can be
//! swapped, disabled or replaced by one that did not exist when this shipped.

pub mod downloads;
pub mod indexers;
