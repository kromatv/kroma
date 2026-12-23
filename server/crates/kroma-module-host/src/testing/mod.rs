//! Shared [`HostCtx`] test doubles, in two shapes:
//!
//! * [`StubHost`] a host that is not backed by an app at all. Its answers are
//!   the neutral ones (settings return the caller's default, gates allow, the
//!   bus records rather than delivers) and each is overridable.
//! * [`Recording`] a decorator over a REAL host, forwarding everything but
//!   capturing the bus traffic. For tests that need the app's true behaviour and
//!   only want to see what it published.
//!
//! Gated on the `testing` feature so it never reaches a release build; the
//! crates that use it enable it as a dev-dependency.

mod log;
mod recording;
mod stub;

pub use log::Published;
pub use recording::Recording;
pub use stub::StubHost;

#[cfg(test)]
pub(crate) mod fixtures {
    use kroma_module_wire::{
        EpisodeInfo, LibraryScope, MatchCandidate, NotificationEvent, NotificationSpec, User,
    };

    pub fn candidate() -> MatchCandidate {
        MatchCandidate {
            tmdb_id: 438631,
            title: "Dune".into(),
            original_title: None,
            year: Some(2021),
            poster_url: None,
            overview: None,
            rating: None,
            score: 0.98,
            current: false,
        }
    }

    pub fn episode() -> EpisodeInfo {
        EpisodeInfo {
            episode: 1,
            name: Some("Winter Is Coming".into()),
            overview: None,
            air_date: Some("2011-04-17".into()),
            still_url: None,
        }
    }

    pub fn spec() -> NotificationSpec {
        NotificationSpec::new(
            NotificationEvent::RequestApproved,
            "notifications.request.approved.title",
            "notifications.request.approved.body",
        )
    }

    pub fn user() -> User {
        User {
            id: "u1".into(),
            email: "a@b.c".into(),
            username: "ana".into(),
            avatar_url: None,
            language: None,
            audio_language: None,
            subtitle_language: None,
            permissions: Vec::new(),
            libraries: LibraryScope::All,
            created_at: "2024-01-01T00:00:00Z".into(),
            has_pin: false,
        }
    }
}
