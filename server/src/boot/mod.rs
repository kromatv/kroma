//! Composition-root helpers. `main` stays the one place that names the whole
//! server; each submodule owns one thing it has to build.

#[cfg(target_os = "linux")]
pub mod allocator;
pub mod answering;
pub mod background;
pub mod beside;
pub mod door;
#[cfg(unix)]
pub mod folders;
#[cfg(feature = "hotpatch")]
pub mod hot;
pub mod https;
pub mod memory_timeline;
pub mod own_connection;
pub mod profiling;
pub mod public_certificate;
pub mod relay;
pub mod scan;
pub mod seam;
pub mod serve;
pub mod shutdown;
#[cfg(unix)]
pub mod sockets;
pub mod sound;
pub mod startup;
pub mod state;
pub mod tracing;
pub mod transcriber;
pub mod trial;
pub mod warm;
pub mod wiring;

#[cfg(test)]
mod tests;
