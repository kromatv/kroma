//! The one way an ffmpeg or ffprobe command names its input.

pub use kroma_primitives::input::{file, file_as, generated, written_to, written_to_it};

#[cfg(test)]
mod tests;
