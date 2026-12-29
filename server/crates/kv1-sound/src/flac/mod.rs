//! FLAC sound: what a stream says of itself, and what it sounds like in stereo.
//! Written from RFC 9639.

mod decoder;
mod frame;
mod samples;
mod stream;

pub(crate) use decoder::Decoder;
pub use stream::Stream;
