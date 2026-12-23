use super::*;
use crate::media::test_support::pool;
use crate::testing::TempPool;
use rusqlite::params;

const ART: &str = "/api/images/feedfeedfeedfeed.webp";

fn seeded() -> TempPool {
    let p = pool();
    let conn = p.get().unwrap();
    conn.execute(
        "INSERT INTO libraries (id,name,kind,path,added_at) VALUES ('lib','L','shows','/x','t')",
        [],
    )
    .unwrap();
    conn.execute(
        "INSERT INTO shows (id,library,title,added_at) VALUES ('s1','lib','Show','t')",
        [],
    )
    .unwrap();
    conn.execute(
        "INSERT INTO items (id,kind,title,container,library,show_id,season,episode,added_at) \
         VALUES ('e1','episode','Ep','mkv','lib','s1',1,1,'t')",
        [],
    )
    .unwrap();
    conn.execute(
        "INSERT INTO items (id,kind,title,container,library,added_at) \
         VALUES ('m1','movie','Film','mkv','lib','t')",
        [],
    )
    .unwrap();
    drop(conn);
    p
}

fn meta_with(url: &str) -> String {
    format!(r#"{{"tmdbId":1,"tmdbUrl":"x","genres":[],"backdropUrl":"{url}"}}"#)
}

#[test]
fn a_shows_own_art_answers_with_the_show() {
    let p = seeded();
    p.get()
        .unwrap()
        .execute(
            "UPDATE shows SET metadata = ?1 WHERE id = 's1'",
            params![meta_with(ART)],
        )
        .unwrap();

    let owner = art_owner(&p, ART).unwrap();

    assert_eq!(
        owner,
        Some(ArtOwner {
            kind: SHOW,
            id: "s1".into()
        })
    );
}

#[test]
fn an_episode_still_answers_with_its_show_and_a_movie_with_itself() {
    let p = seeded();
    p.get()
        .unwrap()
        .execute(
            "UPDATE items SET metadata = ?1 WHERE id = 'e1'",
            params![meta_with(ART)],
        )
        .unwrap();
    p.get()
        .unwrap()
        .execute(
            "UPDATE items SET metadata = ?1 WHERE id = 'm1'",
            params![meta_with("/api/images/movie.webp")],
        )
        .unwrap();

    assert_eq!(
        art_owner(&p, ART).unwrap(),
        Some(ArtOwner {
            kind: SHOW,
            id: "s1".into()
        })
    );
    assert_eq!(
        art_owner(&p, "/api/images/movie.webp").unwrap(),
        Some(ArtOwner {
            kind: ITEM,
            id: "m1".into()
        })
    );
}

#[test]
fn a_languages_poster_a_season_portrait_and_a_listed_still_name_their_subject() {
    let p = seeded();
    crate::translations::put(
        &p,
        SHOW,
        "s1",
        "fr",
        crate::translations::TMDB,
        &crate::translations::TransData {
            poster_url: Some("/api/images/fr.webp".into()),
            ..Default::default()
        },
    )
    .unwrap();
    crate::set_season_cast(
        &p,
        "s1",
        1,
        &[kroma_domain::CastMember {
            name: "A".into(),
            tmdb_id: None,
            character: None,
            profile_url: Some("/api/images/face.webp".into()),
        }],
    )
    .unwrap();
    crate::replace_episode_guide(
        &p,
        "s1",
        1,
        &[kroma_domain::ListedEpisode {
            episode: 2,
            title: None,
            overview: None,
            air_date: None,
            still_url: Some("/api/images/gap.webp".into()),
        }],
    )
    .unwrap();

    for url in [
        "/api/images/fr.webp",
        "/api/images/face.webp",
        "/api/images/gap.webp",
    ] {
        assert_eq!(
            art_owner(&p, url).unwrap(),
            Some(ArtOwner {
                kind: SHOW,
                id: "s1".into()
            }),
            "{url}"
        );
    }
}

#[test]
fn art_a_show_and_a_movie_both_name_answers_with_the_show() {
    let p = seeded();
    for table in ["shows", "items"] {
        p.get()
            .unwrap()
            .execute(
                &format!("UPDATE {table} SET metadata = ?1 WHERE id IN ('s1', 'm1')"),
                params![meta_with(ART)],
            )
            .unwrap();
    }

    let owner = art_owner(&p, ART).unwrap();

    assert_eq!(
        owner,
        Some(ArtOwner {
            kind: SHOW,
            id: "s1".into()
        })
    );
}

#[test]
fn an_episode_no_show_holds_answers_with_itself() {
    let p = seeded();
    p.get()
        .unwrap()
        .execute(
            "UPDATE items SET metadata = ?1, show_id = NULL WHERE id = 'e1'",
            params![meta_with(ART)],
        )
        .unwrap();

    let owner = art_owner(&p, ART).unwrap();

    assert_eq!(
        owner,
        Some(ArtOwner {
            kind: ITEM,
            id: "e1".into()
        })
    );
}

#[test]
fn a_languages_poster_of_a_movie_answers_with_the_movie() {
    let p = seeded();
    crate::translations::put(
        &p,
        ITEM,
        "m1",
        "fr",
        crate::translations::TMDB,
        &crate::translations::TransData {
            poster_url: Some(ART.into()),
            ..Default::default()
        },
    )
    .unwrap();

    let owner = art_owner(&p, ART).unwrap();

    assert_eq!(
        owner,
        Some(ArtOwner {
            kind: ITEM,
            id: "m1".into()
        })
    );
}

#[test]
fn an_image_nothing_names_has_no_owner() {
    let p = seeded();

    assert_eq!(art_owner(&p, ART).unwrap(), None);
}

#[test]
fn a_wildcard_in_the_name_matches_nothing_but_itself() {
    let p = seeded();
    p.get()
        .unwrap()
        .execute(
            "UPDATE shows SET metadata = ?1 WHERE id = 's1'",
            params![meta_with(ART)],
        )
        .unwrap();

    assert_eq!(
        art_owner(&p, "/api/images/________________.webp").unwrap(),
        None
    );
    assert_eq!(art_owner(&p, "/api/images/feed%.webp").unwrap(), None);
}
