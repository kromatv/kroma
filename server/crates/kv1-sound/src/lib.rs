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
mod making;
pub mod opus;
mod reader;
mod room;
mod stream;
mod transform;
pub mod truehd;
mod writer;

pub use converter::{Converter, Frames};
pub use form::Form;
pub use leveller::Levels;
pub use making::Making;
pub use stream::Stream;
