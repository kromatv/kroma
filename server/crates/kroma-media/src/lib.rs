//! Reading and re-encoding one media input, for whoever holds it.
//!
//! Nothing here knows a catalog: an input is a local file, a program is
//! named by whoever asked for it, and the engine is told the directory it may
//! write in rather than deriving one. A module links this crate and a database
//! never comes with it.

pub mod aac;
pub mod audio;
pub mod external_subtitles;
pub mod ffmpeg_gate;
pub mod ffmpeg_run;
pub mod gray;
pub mod hls;
pub mod indexes;
pub mod input;
pub mod listening;
pub mod loudness;
pub mod machine;
pub mod offline;
pub mod page_cache;
pub mod playlist;
pub mod preview;
pub mod probe;
pub mod program;
pub mod storyboard;
pub mod stream;
pub mod subtitles;
pub mod tmp_file;
pub mod video;

mod credential;
mod engine;
mod json_error;
mod meter;
#[cfg(test)]
mod test_support;

pub use credential::Credential;
pub use engine::VideoEngine;
pub use meter::{ByteMeter, Unmetered};
