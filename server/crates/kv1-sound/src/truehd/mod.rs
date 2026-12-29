//! TrueHD sound: what a stream says of itself, and what it sounds like in stereo.
//! A film holds its own stereo mix as the first of several layers, the others add
//! the channels of a larger room to it: only the first is read.
//!
//! Units and layers are as Dolby's bitstream description has them. It leaves out
//! what a layer holds, which was learned from the decoders there are, and checked
//! against them on real recordings.

mod channel;
mod decoder;
mod layer;
mod loudness;
mod matrix;
mod params;
mod restart;
mod stream;
#[cfg(test)]
pub(crate) mod testing;
mod unit;

pub(crate) use decoder::Decoder;
pub use stream::Stream;

/// The most channels a layer has, and the two of noise that are mixed with them.
const MOST: usize = 16;
