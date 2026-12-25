use super::super::session::testing::{film_of, registry, LIVE};
use super::*;

const FILM: &str = "itA:copy:0:a0";
const FURTHER_IN: &str = "itA:copy:600:a0";
const ANOTHER: &str = "itB:copy:0:a0";

#[tokio::test]
async fn each_film_is_named_once_however_many_remuxes_read_it() {
    let open = [(FILM, LIVE), (FURTHER_IN, LIVE), (ANOTHER, LIVE)];
    let (s, _dir) = registry("release-films", 8, &open).await;

    let films = s.films().await;

    assert_eq!(films, BTreeSet::from([film_of(FILM), film_of(ANOTHER)]));
}

#[cfg(target_os = "linux")]
#[tokio::test(start_paused = true)]
async fn a_film_being_remuxed_leaves_the_page_cache_without_being_asked_to() {
    use crate::page_cache::testing::{film_in_memory, is_on_a_disk, pages_held};
    let dir = kroma_testing::temp_dir("release-film");
    let film = dir.path().join("film");
    film_in_memory(&film);
    let key = format!("{}:copy:0:a0", film.display());
    let (s, _sessions) = registry("release-timer", 8, &[(&key, LIVE)]).await;

    Arc::new(s).keep_releasing_films();
    sleep(EVERY * 3).await;

    assert!(!is_on_a_disk(dir.path()) || pages_held(&film) == 0);
}
