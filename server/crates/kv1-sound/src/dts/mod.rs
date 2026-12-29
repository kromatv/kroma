//! DTS sound: what a stream says of itself, and what it sounds like in stereo.
//! What DTS-HD adds after each frame is left out.
//!
//! Written from ETSI TS 102 114. It leaves out its two largest tables, so
//! `predictions.bin` and `shapes.bin` were measured: a frame was made for each of
//! their entries, and what a decoder played was turned back into its numbers.

mod bands;
mod bank;
mod bass;
mod books;
mod codes;
mod coding;
mod decoder;
mod frame;
mod mixer;
mod samples;
mod stream;
mod tables;
#[cfg(test)]
pub(crate) mod testing;
mod vectors;

pub(crate) use decoder::Decoder;
pub use stream::Stream;

/// How many bands the sound of a channel is cut into.
const BANDS: usize = 32;

/// The most channels a frame holds, the bass aside.
const CHANNELS: usize = 5;
