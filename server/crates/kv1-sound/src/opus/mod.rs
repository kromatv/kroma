//! Opus sound: what a stream says of itself, and what it sounds like in stereo.
//! Written from RFC 6716, with the corrections of RFC 8251.

mod celt;
mod decoder;
mod packet;
mod range;
mod speech;
mod stream;
mod substream;
#[cfg(test)]
mod testing;

pub(crate) use decoder::Decoder;
pub use stream::Stream;

/// What every track sounds at, whatever it was made from.
pub(crate) const RATE: u32 = 48_000;
