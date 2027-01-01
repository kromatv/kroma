#![doc = include_str!("../README.md")]
#![warn(missing_docs)]

pub mod aac;
mod bits;
mod blend;
mod check;
mod coding;
mod converter;
pub mod dolby;
pub mod dts;
pub mod flac;
mod form;
mod hearing;
mod leveller;
mod listener;
mod making;
mod meter;
mod mono;
pub mod opus;
mod pauses;
mod reader;
mod resampler;
mod room;
mod stream;
mod transform;
pub mod truehd;
mod writer;

pub use aac::silent_aac;
pub use blend::{Blend, Passage};
pub use coding::Frames;
pub use converter::Converter;
pub use form::Form;
pub use leveller::Levels;
pub use listener::Listener;
pub use making::Making;
pub use meter::{Loudness, Meter};
pub use mono::Mono;
pub use pauses::Pauses;
pub use stream::Stream;
