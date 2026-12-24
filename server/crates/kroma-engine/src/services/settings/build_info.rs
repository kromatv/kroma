//! What the running binary is.

use std::sync::OnceLock;

// Must come from the server binary: `env!("CARGO_PKG_VERSION")` here would be the
// engine crate's stale version, not the released server's.
static BUILD_INFO: OnceLock<Build> = OnceLock::new();

/// What the running binary is: its released version, the commit it was built
/// from, when it was built, the target triple it was built for, and the CI
/// build number (minutes since 2020; 0 for a local build).
#[derive(Debug, Clone, Copy)]
pub struct Build {
    pub version: &'static str,
    pub commit: &'static str,
    pub built: &'static str,
    pub target: &'static str,
    pub number: u64,
}

/// Call once from the server binary; later calls are ignored.
pub fn set_build_info(build: Build) {
    let _ = BUILD_INFO.set(build);
}

/// What the binary reported at startup, or an "unknown" stand-in in a test or a
/// unit build where nothing called [`set_build_info`].
pub fn build_info() -> Build {
    BUILD_INFO.get().copied().unwrap_or(Build {
        version: env!("CARGO_PKG_VERSION"),
        commit: "unknown",
        built: "unknown",
        target: "unknown",
        number: 0,
    })
}
