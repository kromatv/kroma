use kroma_domain::Kind;

use super::*;
use crate::localize::test_support::*;
use crate::set_season_cast;
use crate::testing::TempPool;
use crate::translations;

fn member(name: &str, tmdb_id: Option<u64>) -> CastMember {
    CastMember {
        name: name.into(),
        tmdb_id,
        ..CastMember::default()
    }
}

fn credit(pool: &TempPool, (kind, id): (&str, &str), cast: Vec<CastMember>) {
    let core = metadata_core::MetaCore {
        cast,
        ..metadata_core::MetaCore::default()
    };
    metadata_core::write_core(&pool.get().unwrap(), kind, id, &core).unwrap();
}

fn play(pool: &TempPool, (kind, id): (&str, &str), characters: &[&str]) {
    let characters = characters.iter().map(|name| Some((*name).into())).collect();
    translations::put(pool, kind, id, "fr", translations::TMDB, &td("T", characters)).unwrap();
}

fn told(cast: &[CastMember]) -> Vec<(&str, Option<&str>)> {
    cast.iter().map(|member| (member.name.as_str(), member.character.as_deref())).collect()
}

#[test]
fn the_cast_of_a_film_says_who_they_play_in_the_reader_s_language() {
    let pool = pool();
    credit(&pool, (metadata_core::ITEM, "m"), vec![member("Cary Grant", Some(2638))]);
    play(&pool, (metadata_core::ITEM, "m"), &["Pierre Joshua"]);

    let cast = cast_of(&pool, &item("m", Kind::Movie), "fr").unwrap();

    assert_eq!(told(&cast), [("Cary Grant", Some("Pierre Joshua"))]);
}

#[test]
fn an_episode_has_the_cast_of_its_season_then_of_its_series_each_once() {
    let pool = pool();
    pool.sql(
        "INSERT INTO libraries (id,name,kind,path,added_at) VALUES ('lib','L','shows','/x','t');
         INSERT INTO shows (id,library,title,added_at) VALUES ('s','lib','S','t')",
    );
    let season = [member("Adam Scott", Some(36801)), member("No Number", None)];
    set_season_cast(&pool, "s", 2, &season).unwrap();
    let series = ["Adam S.", "No Number", "Britt Lower"].map(|name| member(name, None));
    let [mut adam, unknown, britt] = series;
    adam.tmdb_id = Some(36801);
    credit(&pool, (metadata_core::SHOW, "s"), vec![adam, unknown, britt]);
    play(&pool, ("season_cast", "s:2"), &["Mark"]);
    play(&pool, (metadata_core::SHOW, "s"), &["Mark S.", "Nobody", "Helly"]);
    let episode = MediaItem {
        show_id: Some("s".into()),
        season: Some(2),
        ..item("e", Kind::Episode)
    };

    let cast = cast_of(&pool, &episode, "fr").unwrap();

    let expected = [("Adam Scott", Some("Mark")), ("No Number", None), ("Britt Lower", Some("Helly"))];
    assert_eq!(told(&cast), expected);
}

#[test]
fn a_title_no_provider_described_has_nobody() {
    let pool = pool();

    let cast = cast_of(&pool, &item("m", Kind::Movie), "fr").unwrap();

    assert!(cast.is_empty());
}
