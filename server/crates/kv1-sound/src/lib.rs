#![doc = include_str!("../README.md")]
#![warn(missing_docs)]

mod aac;
mod bits;
mod check;
mod converter;
pub mod dolby;
pub mod dts;
pub mod flac;
mod leveller;
pub mod opus;
mod reader;
mod room;
mod stream;
mod transform;
pub mod truehd;

pub use converter::{Converter, Frames, STEP};
pub use leveller::Levels;
pub use stream::Stream;
