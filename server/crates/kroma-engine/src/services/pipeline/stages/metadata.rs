//! Pipeline stage `metadata`: resolve TMDB metadata per movie and show, through
//! [`crate::services::enrich::enrich_one`]. Idempotent, and TMDB misses are
//! recorded `done` so they stop being retried every run.

use anyhow::Result;

use crate::db::metadata_core::{ITEM, SHOW};
use crate::domain::matching::beyond_latin;
use crate::model::Kind;
use crate::services::jobs::JobContext;
use crate::state::SharedState;

use super::common::stage;

stage! {
    short: "metadata",
    subject_kind: "item",
    concurrency: 8,
    pause_for_playback: false,
    schedule: Some("15 4 * * *"),
    triggers: &[],
}

// Stills were once fetched 300 px wide: this visits every show again, once.
const WIDE_STILLS: &str = "wide-stills";

// Episodes inherit their show's metadata, so they are not enumerated here.
fn enumerate(state: &SharedState) -> Result<Vec<(String, String)>> {
    let films = crate::db::list_items(&state.db, None)?
        .into_iter()
        .filter(|item| matches!(item.kind, Kind::Movie | Kind::Video))
        .map(|film| {
            let read = format!("{}:{}", film.title, film.year.unwrap_or(0));
            (film.id, film.title, read)
        });
    let shows = crate::db::list_shows(&state.db, None)?
        .into_iter()
        .map(|show| {
            let year = show.year.unwrap_or(0);
            let read = format!("{}:{year}:{}:{WIDE_STILLS}", show.title, show.episode_count);
            (show.id, show.title, read)
        });
    Ok([signed(state, ITEM, films)?, signed(state, SHOW, shows)?].concat())
}

// The operator's pin, the languages and the payload's revision are part of it, or a change to one
// would never be read again.
fn signed(
    state: &SharedState,
    kind: &str,
    titles: impl Iterator<Item = (String, String, String)>,
) -> Result<Vec<(String, String)>> {
    let pins = crate::db::tmdb_pin::all_for_kind(&state.db, kind)?;
    let languages = crate::i18n::content_locales().join(",");
    let revision = crate::db::translations::REV;
    let sign = |(id, title, read): (String, String, String)| {
        let pin = pins.get(&id).copied().unwrap_or(0);
        let letters = letters_compared(&title);
        let signature = format!("{read}:{pin}:{languages}:r{revision}{letters}");
        (id, signature)
    };
    Ok(titles.map(sign).collect())
}

// Titles beyond Latin were once compared without their letters and recorded as
// missed: this visits those again, and only those.
fn letters_compared(title: &str) -> &'static str {
    if beyond_latin(title) {
        ":every-letter"
    } else {
        ""
    }
}

fn process(ctx: &JobContext, id: &str) -> Result<()> {
    // Movies are `items`; shows are not, so a hit on `get_item` means "movie".
    let is_show = crate::db::get_item(&ctx.state.db, id)?.is_none();
    crate::services::enrich::enrich_one(&ctx.state, id, is_show)
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;
    use crate::test_support;

    #[test]
    fn the_signature_carries_the_stored_payloads_revision() {
        let state = test_support::test_state();
        test_support::seed_movie(&state, "m1");

        let sigs = enumerate(&state).unwrap();

        let (_, sig) = sigs.iter().find(|(id, _)| id == "m1").expect("the movie");
        assert!(
            sig.ends_with(&format!(":r{}", crate::db::translations::REV)),
            "signature {sig} does not carry the revision"
        );
    }

    #[test]
    fn every_show_is_visited_again_for_its_wide_stills_and_no_film_is() {
        let state = test_support::test_state();
        test_support::seed_movie(&state, "m1");
        test_support::seed_show_episode(&state, "s1", "e1");

        let signed = enumerate(&state).unwrap();

        let again: Vec<_> = signed.iter().filter(|(_, sig)| sig.contains(WIDE_STILLS)).collect();
        assert_eq!(again.len(), 1);
        assert_eq!(again[0].0, "s1");
    }

    #[test]
    fn a_library_given_languages_has_none_of_its_titles_asked_for_again() {
        let state = test_support::test_state();
        test_support::seed_movie(&state, "m1");
        test_support::seed_show_episode(&state, "s1", "e1");
        let before = enumerate(&state).unwrap();
        let library = |id: &str| json!({ "id": id, "name": id, "folders": [], "language": "ja", "secondLanguage": "fr" });
        let stored = crate::db::list_libraries(&state.db).unwrap();
        let named: Vec<_> = stored.iter().map(|held| library(&held.id)).collect();

        crate::db::settings_set(&state.db, "libraries", &json!(named)).unwrap();

        assert!(!named.is_empty());
        assert_eq!(enumerate(&state).unwrap(), before);
    }

    #[test]
    fn a_title_beyond_latin_is_visited_again_and_the_others_are_not() {
        assert_eq!(letters_compared("Сталкер"), ":every-letter");
        assert_eq!(letters_compared("Amélie"), "");
    }
}
