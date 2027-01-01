//! What is on screen at a moment of a title, for the player: the songs its film plays.

use anyhow::Result;
use serde::Serialize;

use crate::db::{self, Pool};
use crate::model::SongHeard;

pub mod songs;
pub mod soundtracks;
#[cfg(test)]
pub(crate) mod test_support;

/// What was found in the file a title streams by default. A field is absent while
/// nobody has looked for it there, and empty when nothing was found.
#[derive(Debug, Default, PartialEq, Eq, Serialize)]
pub struct OnScreen {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub songs: Option<Vec<SongHeard>>,
}

/// What is on screen in `item_id`, or `None` for an unknown item.
pub fn for_item(pool: &Pool, item_id: &str) -> Result<Option<OnScreen>> {
    let Some(item) = db::get_item(pool, item_id)? else {
        return Ok(None);
    };
    let Some(file_id) = item.default_file_id else {
        return Ok(Some(OnScreen::default()));
    };
    Ok(Some(OnScreen {
        songs: db::file_songs(pool, &file_id)?,
    }))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::test_support::{seed_movie, test_state};

    #[test]
    fn a_title_answers_the_songs_heard_in_its_default_file() {
        let state = test_state();
        seed_movie(&state, "m");
        let song = SongHeard {
            title: "Mean to Me".into(),
            artist: None,
            start_ms: 1_000,
            end_ms: 90_000,
        };
        db::set_file_songs(&state.db, "m-f", std::slice::from_ref(&song)).unwrap();

        let on_screen = for_item(&state.db, "m").unwrap().unwrap();

        assert_eq!(on_screen.songs, Some(vec![song]));
    }

    #[test]
    fn a_title_nobody_listened_to_or_with_no_file_says_nothing_of_songs() {
        let state = test_state();
        seed_movie(&state, "waiting");
        seed_movie(&state, "gone");
        state.sql("DELETE FROM files WHERE item_id = 'gone'");

        let waiting = for_item(&state.db, "waiting").unwrap();
        let gone = for_item(&state.db, "gone").unwrap();

        assert_eq!((waiting, gone), (Some(OnScreen::default()), Some(OnScreen::default())));
    }

    #[test]
    fn an_unknown_title_has_no_answer() {
        let state = test_state();

        assert_eq!(for_item(&state.db, "ghost").unwrap(), None);
    }
}
