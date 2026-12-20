use std::sync::Arc;

use anyhow::Result;

use super::*;
use crate::db;
use crate::model::MediaCard;
use crate::services::sent_json::Encoding;
use crate::test_support::{seed_movie, test_state};

fn seen_lately(state: &SharedState) -> String {
    let ann = db::create_user(&state.db, "ann@t.dev", "ann", "h", &[])
        .unwrap()
        .id;
    db::touch_last_seen(&state.db, &ann).unwrap();
    ann
}

fn renamed(state: &SharedState) {
    state
        .db
        .get()
        .unwrap()
        .execute("UPDATE items SET title = 'Renamed' WHERE id = 'm0'", [])
        .unwrap();
}

fn held(state: &SharedState, locale: &'static str) -> Result<Arc<Vec<MediaCard>>> {
    state
        .listings
        .movie_cards
        .get(&state.db, locale, |_| anyhow::bail!("read by the caller"))
}

async fn read_ahead_seen(state: &SharedState, locale: &'static str) -> Arc<Vec<MediaCard>> {
    for _ in 0..500 {
        if let Ok(movies) = held(state, locale) {
            return movies;
        }
        tokio::time::sleep(Duration::from_millis(10)).await;
    }
    panic!("the listing was not read again before the next ask");
}

#[test]
fn a_start_reads_the_listings_in_the_language_of_the_viewers_seen_lately() {
    let state = test_state();
    seed_movie(&state, "m0");
    seen_lately(&state);

    warm(&state);
    let movies = held(&state, i18n::content_locale(i18n::DEFAULT_LOCALE)).unwrap();

    assert_eq!(movies.len(), 1);
}

#[test]
fn a_start_reads_the_film_list_a_viewer_seen_lately_is_sent() {
    let state = test_state();
    seed_movie(&state, "m0");
    let ann = seen_lately(&state);
    let user = db::user_by_id(&state.db, &ann).unwrap().unwrap();
    let locale = i18n::content_locale(i18n::DEFAULT_LOCALE);
    let listed = ListedFor::of(&Viewer::load(&state, user).unwrap(), locale).unwrap();

    warm(&state);
    let whole = state
        .listings
        .movie_lists
        .get(&state.db, listed, |_| anyhow::bail!("read by the caller"))
        .unwrap();

    assert!(whole.holds(Encoding::Brotli) && whole.holds(Encoding::Gzip));
}

#[test]
fn a_start_with_nobody_seen_reads_no_listing() {
    let state = test_state();
    seed_movie(&state, "m0");

    warm(&state);

    assert!(held(&state, i18n::content_locale(i18n::DEFAULT_LOCALE)).is_err());
}

#[tokio::test]
async fn a_listing_asked_for_is_read_again_once_its_tables_settle() {
    let state = test_state();
    seed_movie(&state, "m0");
    state.listings.movie_cards(&state.db, "en").unwrap();

    let follower = settle::after_settling(state.clone(), Duration::from_millis(10), FOLLOW);
    renamed(&state);
    let ahead = read_ahead_seen(&state, "en").await;
    follower.abort();

    assert_eq!(ahead[0].title, "Renamed");
}
