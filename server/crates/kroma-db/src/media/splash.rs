//! The backdrop sample behind the anonymous sign-in screen.

use anyhow::Result;
use rusqlite::Row;

use super::{SplashEntry, SplashSample, present_show};
use crate::{Pool, Statements, localize};

// The scan only knows a year when the file name carried one (shows rarely do);
// the enriched release date fills the gap.
const SPLASH_SQL: &str = concat!(
    "SELECT kind, id, title, year, backdrop_url, rating, poster_url FROM (\
        SELECT 'movie' AS kind, i.id AS id, i.title AS title, \
               COALESCE(i.year, NULLIF(CAST(substr(mc.release_date,1,4) AS INTEGER),0)) AS year, \
               mc.backdrop_url AS backdrop_url, mc.rating AS rating, \
               mc.poster_url AS poster_url \
          FROM items i JOIN metadata_core mc \
            ON mc.subject_kind='item' AND mc.subject_id=i.id \
         WHERE i.kind='movie' AND i.absent_since IS NULL AND mc.backdrop_url IS NOT NULL \
        UNION ALL \
        SELECT 'show', s.id, s.title, \
               COALESCE(s.year, NULLIF(CAST(substr(mc.release_date,1,4) AS INTEGER),0)), \
               mc.backdrop_url, mc.rating, mc.poster_url \
          FROM shows s JOIN metadata_core mc \
            ON mc.subject_kind='show' AND mc.subject_id=s.id \
         WHERE mc.backdrop_url IS NOT NULL AND ",
    present_show!(),
    ")"
);

/// A sample of backdrop-carrying titles for the anonymous sign-in splash,
/// captions overlaid in `locale`. A fixed-size sample, never a listing: the one
/// catalogue read served without a session.
pub fn splash_entries(pool: &Pool, sample: SplashSample, locale: &str) -> Result<Vec<SplashEntry>> {
    let conn = pool.get()?;
    let titles: Vec<(String, SplashEntry)> = conn.query_map(SPLASH_SQL, [], splash_row)?;
    let mut entries = sample.of(titles, |(id, _)| id);
    localize::overlay_splash(&conn, &mut entries, locale)?;
    Ok(entries.into_iter().map(|(_, e)| e).collect())
}

fn splash_row(r: &Row) -> rusqlite::Result<(String, SplashEntry)> {
    Ok((
        r.get::<_, String>(1)?,
        SplashEntry {
            kind: r.get(0)?,
            title: r.get(2)?,
            year: r.get(3)?,
            backdrop_url: r.get(4)?,
            rating: r.get(5)?,
            poster_url: r.get(6)?,
            trending: false,
        },
    ))
}

#[cfg(test)]
mod tests {
    use rusqlite::{Connection, params};

    use kroma_domain::title_edit::TitleEdit;

    use super::*;
    use crate::art_beside::{BACKDROP, POSTER};
    use crate::media::test_support::*;
    use crate::metadata_core;
    use crate::testing::keep_beside;
    use crate::title_edits::{self, Title};

    fn seed_backdrop(conn: &Connection, kind: &str, id: &str, backdrop: &str) {
        conn.execute(
            "INSERT INTO metadata_core (subject_kind,subject_id,backdrop_url,rating,updated_at) \
             VALUES (?1,?2,?3,7.5,0)",
            params![kind, id, backdrop],
        )
        .unwrap();
    }

    fn at_most(count: usize) -> SplashSample {
        SplashSample { draw: 7, count }
    }

    #[test]
    fn splash_captions_a_title_in_the_asked_for_locale() {
        let p = pool();
        {
            let conn = p.get().unwrap();
            p.sql(
                "INSERT INTO libraries (id,name,kind,path,added_at) VALUES ('lib','L','movies','/x','t')",
            );
            seed_movie(&conn, "m1", "Dune", "lib");
            seed_backdrop(&conn, metadata_core::ITEM, "m1", "/b/m1.jpg");
            p.sql(
                "INSERT INTO shows (id,library,title,added_at) VALUES ('s1','lib','Severance','t')",
            );
            seed_backdrop(&conn, metadata_core::SHOW, "s1", "/b/s1.jpg");
        }
        crate::translations::put(
            &p,
            metadata_core::ITEM,
            "m1",
            "fr",
            "tmdb",
            &crate::translations::TransData {
                title: Some("Dune, première partie".into()),
                ..Default::default()
            },
        )
        .unwrap();
        crate::translations::put(
            &p,
            metadata_core::SHOW,
            "s1",
            "fr",
            "tmdb",
            &crate::translations::TransData {
                title: Some("Séparation".into()),
                ..Default::default()
            },
        )
        .unwrap();

        let mut titles: Vec<String> = splash_entries(&p, at_most(10), "fr")
            .unwrap()
            .into_iter()
            .map(|e| e.title)
            .collect();
        titles.sort();
        assert_eq!(titles, ["Dune, première partie", "Séparation"]);
    }

    #[test]
    fn splash_keeps_the_stored_title_when_the_locale_has_no_translation() {
        let p = pool();
        {
            let conn = p.get().unwrap();
            p.sql(
                "INSERT INTO libraries (id,name,kind,path,added_at) VALUES ('lib','L','movies','/x','t')",
            );
            seed_movie(&conn, "m1", "Dune", "lib");
            seed_backdrop(&conn, metadata_core::ITEM, "m1", "/b/m1.jpg");
        }
        let entries = splash_entries(&p, at_most(10), "de").unwrap();
        assert_eq!(entries.len(), 1);
        assert_eq!(entries[0].title, "Dune");
        assert_eq!(entries[0].backdrop_url, "/b/m1.jpg");
        assert_eq!(
            (entries[0].kind.as_str(), entries[0].trending),
            ("movie", false)
        );
    }

    #[test]
    fn splash_only_offers_titles_that_have_a_backdrop() {
        let p = pool();
        {
            let conn = p.get().unwrap();
            p.sql(
                "INSERT INTO libraries (id,name,kind,path,added_at) VALUES ('lib','L','movies','/x','t')",
            );
            seed_movie(&conn, "m1", "Dune", "lib");
            seed_movie(&conn, "m2", "Arrival", "lib");
            seed_backdrop(&conn, metadata_core::ITEM, "m1", "/b/m1.jpg");
        }
        let entries = splash_entries(&p, at_most(10), "fr").unwrap();
        assert_eq!(entries.len(), 1);
        assert_eq!(entries[0].title, "Dune");
    }

    #[test]
    fn splash_never_hands_back_more_than_the_limit() {
        let p = pool();
        {
            let conn = p.get().unwrap();
            p.sql(
                "INSERT INTO libraries (id,name,kind,path,added_at) VALUES ('lib','L','movies','/x','t')",
            );
            for n in 0..5 {
                let id = format!("m{n}");
                seed_movie(&conn, &id, &format!("Film {n}"), "lib");
                seed_backdrop(&conn, metadata_core::ITEM, &id, "/b/x.jpg");
            }
        }
        assert_eq!(splash_entries(&p, at_most(2), "fr").unwrap().len(), 2);
        assert!(splash_entries(&p, at_most(0), "fr").unwrap().is_empty());
    }

    #[test]
    fn splash_shows_the_name_and_year_written_for_a_title_and_the_backdrop_kept_for_it() {
        let p = pool();
        {
            let conn = p.get().unwrap();
            p.sql(
                "INSERT INTO libraries (id,name,kind,path,added_at) VALUES ('lib','L','movies','/x','t')",
            );
            for id in ["m1", "m2"] {
                seed_movie(&conn, id, "dune.part.one", "lib");
                seed_backdrop(&conn, metadata_core::ITEM, id, &format!("/b/{id}.jpg"));
            }
        }
        crate::translations::put(
            &p,
            metadata_core::ITEM,
            "m1",
            "fr",
            "tmdb",
            &crate::translations::TransData {
                title: Some("Dune, première partie".into()),
                ..Default::default()
            },
        )
        .unwrap();
        let written = TitleEdit {
            title: Some("Dune, version longue".into()),
            year: Some(2022),
            ..Default::default()
        };
        let film = Title {
            kind: metadata_core::ITEM,
            id: "m1",
        };
        title_edits::write(&p, film, &written).unwrap();
        keep_beside(
            &p,
            &[
                (metadata_core::ITEM, "m1", BACKDROP),
                (metadata_core::ITEM, "m1", POSTER),
                (metadata_core::ITEM, "m2", POSTER),
            ],
        );

        let mut entries = splash_entries(&p, at_most(10), "fr").unwrap();

        entries.sort_by_key(|entry| entry.year.is_none());
        assert_eq!(entries[1].backdrop_url, "/b/m2.jpg");
        assert_eq!(entries[0].title, "Dune, version longue");
        assert_eq!(entries[0].year, Some(2022));
        assert_eq!(
            entries[0].backdrop_url,
            "/api/images/beside-m1-backdrop.webp"
        );
        assert_eq!(
            entries[0].poster_url.as_deref(),
            Some("/api/images/beside-m1-poster.webp")
        );
    }
}
