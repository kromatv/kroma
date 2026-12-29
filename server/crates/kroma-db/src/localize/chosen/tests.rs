use kroma_domain::{Kind, ListedEpisode, Season, SectionItem, ShowDetail, SplashEntry};

use crate::art_beside::SEASON;
use crate::localize::test_support::*;
use crate::localize::*;
use crate::metadata_core::{ITEM, SHOW};
use crate::testing::TempPool;
use crate::title_edits::{self, Title};
use crate::translations::{self, TransData};

const ANIME: &str = r#"[
    {"id":"anime","name":"Anime","folders":[],"language":"ja","secondLanguage":"fr"},
    {"id":"films","name":"Films","folders":[]}
]"#;

fn library_list(list: &str) -> TempPool {
    let p = pool();
    p.sql(
        "INSERT INTO libraries (id,name,kind,path,added_at) VALUES
           ('anime','Anime','mixed','/a','t'), ('films','Films','mixed','/f','t');
         INSERT INTO shows (id,title,library,added_at) VALUES ('s1','S','anime','t');
         INSERT INTO items (id,kind,title,container,library,show_id,added_at) VALUES
           ('m1','movie','A','mkv','anime',NULL,'t'), ('m2','movie','B','mkv','films',NULL,'t'),
           ('e1','episode','E','mkv','films','s1','t');",
    );
    crate::settings_set(&p, "libraries", &serde_json::from_str(list).unwrap()).unwrap();
    p
}

fn titled(p: &Pool, kind: &str, id: &str, titles: &[(&str, &str)]) {
    for (lang, title) in titles {
        translations::put(p, kind, id, lang, translations::TMDB, &td(title, vec![])).unwrap();
    }
}

fn every_language(p: &Pool, kind: &str, id: &str) {
    titled(p, kind, id, &[("ja", "JA"), ("fr", "FR"), ("de", "DE")]);
}

fn titles(p: &Pool, ids: &[&str], reader: &str) -> Vec<String> {
    let mut items: Vec<_> = ids.iter().map(|id| item(id, Kind::Movie)).collect();
    overlay_items(p, &mut items, reader).unwrap();
    items.into_iter().map(|item| item.title).collect()
}

#[test]
fn a_library_with_a_language_reads_in_it_and_the_others_in_the_readers() {
    let p = library_list(ANIME);
    every_language(&p, ITEM, "m1");
    every_language(&p, ITEM, "m2");

    assert_eq!(titles(&p, &["m1", "m2"], "de"), ["JA", "DE"]);
    assert_eq!(titles(&p, &["m1", "m2"], "fr"), ["JA", "FR"]);
}

#[test]
fn a_title_the_first_language_lacks_is_read_in_the_second() {
    let p = library_list(ANIME);
    titled(&p, ITEM, "m1", &[("fr", "FR"), ("de", "DE"), ("en", "EN")]);

    assert_eq!(titles(&p, &["m1"], "de"), ["FR"]);
}

#[test]
fn a_name_written_by_hand_comes_before_the_language_of_the_library() {
    let p = library_list(ANIME);
    every_language(&p, ITEM, "m1");
    let written = kroma_domain::title_edit::TitleEdit {
        title: Some("By hand".into()),
        ..Default::default()
    };
    let title = Title {
        kind: ITEM,
        id: "m1",
    };
    title_edits::write(&p, title, &written).unwrap();

    assert_eq!(titles(&p, &["m1"], "de"), ["By hand"]);
}

#[test]
fn a_list_that_names_no_language_or_cannot_be_read_leaves_the_readers() {
    for list in [r#"[{"id":"anime","secondLanguage":"fr"}]"#, "null", "7"] {
        let p = library_list(list);
        every_language(&p, ITEM, "m1");

        assert_eq!(titles(&p, &["m1"], "de"), ["DE"], "{list}");
    }
}

#[test]
fn an_episode_is_read_in_the_language_of_its_show() {
    let p = library_list(ANIME);
    every_language(&p, "episode", "e1");
    every_language(&p, SHOW, "s1");
    let mut episode = item("e1", Kind::Episode);
    episode.show_id = Some("s1".into());

    overlay_each(&p, [&mut episode], "de").unwrap();

    assert_eq!(episode.title, "JA");
    assert_eq!(episode.show_title.as_deref(), Some("JA"));
}

#[test]
fn a_shows_page_is_read_whole_in_the_language_of_its_library() {
    let p = library_list(ANIME);
    every_language(&p, SHOW, "s1");
    every_language(&p, "episode", "e1");
    every_language(&p, "episode_guide", "s1:1:2");
    let spoken = TransData {
        characters: vec![Some("千尋".into())],
        ..TransData::default()
    };
    translations::put(&p, "season_cast", "s1:1", "ja", translations::TMDB, &spoken).unwrap();
    let mut detail = ShowDetail {
        show: show("s1"),
        seasons: vec![Season {
            number: 1,
            episodes: vec![item("e1", Kind::Episode)],
            cast: meta("S").cast,
            missing: vec![ListedEpisode {
                episode: 2,
                title: None,
                overview: None,
                air_date: None,
                still_url: None,
            }],
            ..Season::default()
        }],
        banner_url: None,
    };

    overlay_show_detail(&p, &mut detail, "de").unwrap();

    let season = &detail.seasons[0];
    assert_eq!(detail.show.title, "JA");
    assert_eq!(season.episodes[0].title, "JA");
    assert_eq!(season.missing[0].title.as_deref(), Some("JA"));
    assert_eq!(season.cast[0].character.as_deref(), Some("千尋"));
}

#[test]
fn a_season_only_numbered_in_the_first_language_takes_the_name_of_the_second() {
    let p = library_list(ANIME);
    titled(
        &p,
        SEASON,
        "s1:1",
        &[("ja", "Season 1"), ("fr", "Le Départ"), ("en", "The Start")],
    );
    let mut detail = ShowDetail {
        show: show("s1"),
        seasons: vec![Season {
            number: 1,
            ..Season::default()
        }],
        banner_url: None,
    };

    overlay_show_detail(&p, &mut detail, "de").unwrap();

    assert_eq!(detail.seasons[0].name.as_deref(), Some("Le Départ"));
}

#[test]
fn a_home_row_and_the_sign_in_covers_mix_the_languages_of_their_libraries() {
    let p = library_list(ANIME);
    every_language(&p, ITEM, "m2");
    every_language(&p, SHOW, "s1");
    let mut row = vec![
        SectionItem::Movie {
            item: Box::new(item("m2", Kind::Movie)),
        },
        SectionItem::Show {
            show: Box::new(show("s1")),
        },
    ];
    let cover = |id: &str, kind: &'static str| {
        let entry = serde_json::json!({ "kind": kind, "title": "T", "backdropUrl": "/b" });
        (
            id.to_owned(),
            serde_json::from_value::<SplashEntry>(entry).unwrap(),
        )
    };
    let mut covers = vec![cover("m2", "movie"), cover("s1", "show")];

    overlay_section_items(&p, &mut row, "de").unwrap();
    overlay_splash(&p.get().unwrap(), &mut covers, "de").unwrap();

    assert!(matches!(&row[0], SectionItem::Movie { item } if item.title == "DE"));
    assert!(matches!(&row[1], SectionItem::Show { show } if show.title == "JA"));
    let named: Vec<_> = covers
        .iter()
        .map(|(_, cover)| cover.title.as_str())
        .collect();
    assert_eq!(named, ["DE", "JA"]);
}
