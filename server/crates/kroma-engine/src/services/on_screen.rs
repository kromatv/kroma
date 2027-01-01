//! What is on screen at a moment of a title, for the player: who is seen in it and the
//! songs it plays.

use anyhow::Result;
use serde::Serialize;

use crate::db::localize::cast_of;
use crate::db::{self, Pool};
use crate::model::{CastMember, MediaItem, PersonSeen, SongHeard, Stretch};

pub mod cast;
pub mod faces;
pub mod pictures;
pub mod songs;
pub mod soundtracks;
#[cfg(test)]
pub(crate) mod test_support;

/// What was found in the file a title streams by default. A field is absent while
/// nobody has looked for it there, and empty when nothing was found.
#[derive(Debug, Default, Serialize)]
pub struct OnScreen {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub cast: Option<Vec<PersonOnScreen>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub songs: Option<Vec<SongHeard>>,
}

/// A member of the cast, as the title's page shows them, and when they are seen.
#[derive(Debug, Serialize)]
pub struct PersonOnScreen {
    #[serde(flatten)]
    pub member: CastMember,
    pub seen: Vec<Stretch>,
}

/// What is on screen in `item_id`, its characters named in `locale`, or `None` for an
/// unknown item.
pub fn for_item(pool: &Pool, item_id: &str, locale: &str) -> Result<Option<OnScreen>> {
    let Some(item) = db::get_item(pool, item_id)? else {
        return Ok(None);
    };
    let Some(file_id) = item.default_file_id.as_deref() else {
        return Ok(Some(OnScreen::default()));
    };
    let seen = db::file_cast(pool, file_id)?;
    Ok(Some(OnScreen {
        cast: seen.map(|seen| people(pool, (&item, seen), locale)).transpose()?,
        songs: db::file_songs(pool, file_id)?,
    }))
}

fn people(
    pool: &Pool,
    (item, seen): (&MediaItem, Vec<PersonSeen>),
    locale: &str,
) -> Result<Vec<PersonOnScreen>> {
    let cast = cast_of(pool, item, locale)?;
    let known = |person: &PersonSeen| {
        let of_number = |member: &&CastMember| person.tmdb_id.is_some() && member.tmdb_id == person.tmdb_id;
        let of_name = |member: &&CastMember| member.name == person.name;
        cast.iter().find(of_number).or_else(|| cast.iter().find(of_name)).cloned()
    };
    let shown = seen.into_iter().filter_map(|person| {
        let member = known(&person)?;
        Some(PersonOnScreen { member, seen: person.seen })
    });
    Ok(shown.collect())
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;
    use crate::db::metadata_core::{ITEM, MetaCore, write_core};
    use crate::test_support::{seed_movie, test_state};

    fn told(pool: &Pool, item_id: &str) -> serde_json::Value {
        serde_json::to_value(for_item(pool, item_id, "en").unwrap()).unwrap()
    }

    fn member(name: &str, tmdb_id: Option<u64>) -> CastMember {
        CastMember {
            name: name.into(),
            tmdb_id,
            ..CastMember::default()
        }
    }

    fn seen(name: &str, tmdb_id: Option<u64>) -> PersonSeen {
        let stretch = Stretch {
            start_ms: 1_000,
            end_ms: 9_000,
        };
        PersonSeen {
            name: name.into(),
            tmdb_id,
            seen: vec![stretch],
        }
    }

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
        db::set_file_songs(&state.db, "m-f", &[song]).unwrap();

        let on_screen = told(&state.db, "m");

        let song = json!({ "title": "Mean to Me", "startMs": 1_000, "endMs": 90_000 });
        assert_eq!(on_screen, json!({ "songs": [song] }));
    }

    #[test]
    fn someone_seen_is_shown_as_the_cast_has_them_now_and_left_out_once_it_has_not() {
        let state = test_state();
        seed_movie(&state, "m");
        let core = MetaCore {
            cast: vec![member("Archibald Leach", Some(2638)), member("Extra", None)],
            ..MetaCore::default()
        };
        write_core(&state.db.get().unwrap(), ITEM, "m", &core).unwrap();
        let people = [seen("Cary Grant", Some(2638)), seen("Extra", None), seen("Gone", Some(7))];
        db::set_file_cast(&state.db, "m-f", &people).unwrap();

        let on_screen = told(&state.db, "m");

        let seen = json!([{ "startMs": 1_000, "endMs": 9_000 }]);
        let cast = json!([
            { "name": "Archibald Leach", "tmdbId": 2638, "seen": seen },
            { "name": "Extra", "seen": seen },
        ]);
        assert_eq!(on_screen, json!({ "cast": cast }));
    }

    #[test]
    fn a_title_nobody_looked_at_or_with_no_file_says_nothing() {
        let state = test_state();
        seed_movie(&state, "waiting");
        seed_movie(&state, "gone");
        state.sql("DELETE FROM files WHERE item_id = 'gone'");

        let (waiting, gone) = (told(&state.db, "waiting"), told(&state.db, "gone"));

        assert_eq!((waiting, gone), (json!({}), json!({})));
    }

    #[test]
    fn an_unknown_title_has_no_answer() {
        let state = test_state();

        assert!(for_item(&state.db, "ghost", "en").unwrap().is_none());
    }
}
