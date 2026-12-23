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
            let read = format!("{}:{year}:{}", show.title, show.episode_count);
            (show.id, show.title, read)
        });
    Ok([signed(state, ITEM, films)?, signed(state, SHOW, shows)?].concat())
}

// What is read of a title in its files, then what was asked for it. The
// operator's pin is part of it, or the ledger keeps the element done under its
// old `title:year` and a correction never gets revisited. So are the languages
// and the stored payload's revision.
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
    fn a_title_beyond_latin_is_visited_again_and_the_others_are_not() {
        assert_eq!(letters_compared("Сталкер"), ":every-letter");
        assert_eq!(letters_compared("Amélie"), "");
    }
}
