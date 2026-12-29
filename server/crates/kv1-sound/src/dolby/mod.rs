//! Dolby sound, AC-3 and E-AC-3: what a stream says of itself, and what it
//! sounds like in stereo.

mod adaptive;
mod allocation;
mod bands;
mod blocks;
mod channel;
mod coder;
mod coupling;
mod decoder;
mod extension;
mod frame;
mod mantissas;
mod mixer;
mod model;
mod noise;
mod plan;
mod sides;
mod stream;
mod tables;
#[cfg(test)]
mod testing;
mod vectors;

pub(crate) use coder::{CONFIG, DELAY, Encoder, SAMPLES};
pub(crate) use decoder::Decoder;
pub use stream::Stream;
