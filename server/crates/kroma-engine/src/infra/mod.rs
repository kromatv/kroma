//! Outbound adapters: OS/process/network/filesystem integrations.

pub mod awaited;
pub mod crashbuf;
pub mod direct_call;
pub mod events;
pub mod external_subtitles;
pub mod folder_usage;
pub mod image;
pub mod llm;
pub mod logbuf;
pub mod loudness;
pub mod metadata;
pub mod metrics;
pub mod nfo;
pub(crate) mod or_warn;
pub mod previews;
pub mod probe;
pub mod reach;
pub(crate) mod read_through;
pub mod storyboard;
pub mod subtitles;
pub mod theme;
pub mod watch;
pub(crate) mod workers;
