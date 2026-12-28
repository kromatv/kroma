use std::time::Duration;

use super::{Registry, Session, PLAYING};

const A_BREAK: Duration = Duration::from_secs(30 * 60);

impl Session {
    fn left_open(&self) -> bool {
        self.state != PLAYING && self.stood_still() >= A_BREAK
    }
}

impl Registry {
    /// Whether somebody watches, or stopped the film for a break. A player left on
    /// pause for longer than half an hour is one nobody came back to.
    pub fn watched(&self) -> bool {
        self.list().iter().any(|session| !session.left_open())
    }
}

#[cfg(test)]
impl Registry {
    pub(crate) fn stood_still_for(&self, id: &str, minutes: u64) {
        let mut sessions = self.inner.write().unwrap();
        let session = sessions.get_mut(id).expect("the session was just opened");
        session.moved_at -= Duration::from_secs(minutes * 60);
    }
}

#[cfg(test)]
mod tests {
    use super::super::test_support::{beat, ping, rewind};
    use super::*;

    fn standing_still(state: &str, minutes: u64) -> Registry {
        let players = Registry::new();
        beat(&players, ping("s1", 1000, state), "u1");
        players.stood_still_for("s1", minutes);
        beat(&players, ping("s1", 1000, state), "u1");
        players
    }

    #[test]
    fn a_film_on_pause_is_watched_for_half_an_hour() {
        assert!(standing_still("paused", 29).watched());
        assert!(!standing_still("paused", 30).watched());
    }

    #[test]
    fn a_player_that_says_it_plays_is_watched_however_long_it_stands_still() {
        assert!(standing_still("playing", 600).watched());
    }

    #[test]
    fn one_player_left_open_does_not_hide_another_that_is_watched() {
        let players = standing_still("paused", 600);
        beat(&players, ping("s2", 1000, "playing"), "u2");

        assert!(players.watched());
    }

    #[test]
    fn nobody_watches_once_the_player_is_gone() {
        let players = standing_still("playing", 0);
        rewind(&players, "s1", 31);

        assert!(!players.watched());
        assert!(!Registry::new().watched());
    }
}
