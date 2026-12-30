#![doc = include_str!("../README.md")]
#![warn(missing_docs)]

mod aac;
mod bits;
mod check;
mod converter;
pub mod dolby;
pub mod dts;
pub mod flac;
mod form;
mod leveller;
mod listener;
mod making;
mod meter;
pub mod opus;
mod reader;
mod room;
mod stream;
mod transform;
pub mod truehd;
mod writer;

pub use aac::silent_aac;
pub use converter::{Converter, Frames};
pub use form::Form;
pub use leveller::Levels;
pub use listener::Listener;
pub use making::Making;
pub use meter::{Loudness, Meter};
pub use stream::Stream;
