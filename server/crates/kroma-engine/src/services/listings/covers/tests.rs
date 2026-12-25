use std::collections::BTreeSet;

use crate::db::testing::temp_pool;
use crate::db::Pool;
use crate::model::{SplashEntry, SplashSample};
use crate::services::listings::Listings;

fn library(pool: &Pool) {
    pool.execute(
        "INSERT OR IGNORE INTO libraries (id,name,kind,path,added_at) VALUES ('l','l','movies','/x','t')",
        [],
    )
    .unwrap();
}

fn seed_film(pool: &Pool, id: &str, backdrop: Option<&str>) {
    library(pool);
    pool.execute(
        "INSERT INTO items (id,kind,title,container,library,added_at,metadata) \
         VALUES (?1,'movie',?1,'mkv','l','t',json_object('tmdbId',1,'tmdbUrl','x','genres',json_array(), \
             'releaseDate','2016-11-10','rating',7.5,'posterUrl','/poster.webp','backdropUrl',?2))",
        (id, backdrop),
    )
    .unwrap();
}

fn seed_show(pool: &Pool, id: &str) {
    library(pool);
    pool.execute(
        "INSERT INTO shows (id,library,title,year,added_at,metadata) \
         VALUES (?1,'l',?1,2017,'t',json_object('tmdbId',2,'tmdbUrl','x','genres',json_array(), \
             'releaseDate','2020-01-01','backdropUrl','/show.webp'))",
        [id],
    )
    .unwrap();
}

fn seed_stored_backdrop(pool: &Pool, film: &str) {
    pool.execute(
        "INSERT INTO metadata_core (subject_kind,subject_id,backdrop_url,updated_at) \
         VALUES ('item',?1,'/stored.webp',0)",
        [film],
    )
    .unwrap();
}

fn read_in_french(pool: &Pool) -> Listings {
    let list = Listings::new(pool);
    list.read_in(pool, &BTreeSet::from(["fr"]), &BTreeSet::new())
        .unwrap();
    list
}

fn at_most(count: usize) -> SplashSample {
    SplashSample { draw: 7, count }
}

fn titles(covers: &[SplashEntry]) -> BTreeSet<&str> {
    covers.iter().map(|cover| cover.title.as_str()).collect()
}

#[test]
fn covers_are_drawn_from_the_films_and_shows_already_read_in_the_language() {
    let pool = temp_pool("covers-held");
    seed_film(&pool, "Arrival", Some("/film.webp"));
    seed_show(&pool, "Dark");
    let list = read_in_french(&pool);

    let mut covers = list.covers(&pool, "fr", at_most(2)).unwrap();

    covers.sort_by(|a, b| a.title.cmp(&b.title));
    assert_eq!(
        serde_json::to_value(&covers).unwrap(),
        serde_json::json!([
            {
                "kind": "movie", "title": "Arrival", "year": 2016, "rating": 7.5,
                "backdropUrl": "/film.webp", "posterUrl": "/poster.webp"
            },
            { "kind": "show", "title": "Dark", "year": 2017, "backdropUrl": "/show.webp" }
        ])
    );
}

#[test]
fn a_title_without_a_backdrop_is_never_drawn() {
    let pool = temp_pool("covers-bare");
    seed_film(&pool, "Arrival", Some("/film.webp"));
    seed_film(&pool, "Heat", None);
    let list = read_in_french(&pool);

    let drawn: Vec<_> = (0..20)
        .flat_map(|draw| {
            list.covers(&pool, "fr", SplashSample { draw, count: 1 })
                .unwrap()
        })
        .collect();

    assert_eq!(drawn.len(), 20);
    assert_eq!(titles(&drawn), BTreeSet::from(["Arrival"]));
}

#[test]
fn every_title_comes_first_under_some_draw_and_shows_once() {
    let pool = temp_pool("covers-random");
    let films = ["Alien", "Arrival", "Dune", "Heat", "Ran"];
    for film in films {
        seed_film(&pool, film, Some("/film.webp"));
    }
    let list = read_in_french(&pool);

    let every = list.covers(&pool, "fr", at_most(5)).unwrap();
    let firsts: Vec<_> = (0..100)
        .flat_map(|draw| {
            list.covers(&pool, "fr", SplashSample { draw, count: 1 })
                .unwrap()
        })
        .collect();

    assert_eq!(titles(&every), BTreeSet::from(films));
    assert_eq!(titles(&firsts), BTreeSet::from(films));
}

#[test]
fn a_language_not_read_yet_is_answered_by_the_database_and_not_kept() {
    let pool = temp_pool("covers-unread");
    seed_film(&pool, "Arrival", Some("/film.webp"));
    seed_stored_backdrop(&pool, "Arrival");
    let list = read_in_french(&pool);

    let covers = list.covers(&pool, "en", at_most(1)).unwrap();

    assert_eq!(covers[0].backdrop_url, "/stored.webp");
    assert!(list.movie_cards.last(&"en").is_none());
}

#[test]
fn a_library_with_fewer_covers_than_asked_for_is_read_from_the_database() {
    let pool = temp_pool("covers-few");
    seed_film(&pool, "Arrival", Some("/film.webp"));
    seed_stored_backdrop(&pool, "Arrival");
    let list = read_in_french(&pool);

    let covers = list.covers(&pool, "fr", at_most(2)).unwrap();

    assert_eq!(covers.len(), 1);
    assert_eq!(covers[0].backdrop_url, "/stored.webp");
}
