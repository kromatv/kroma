//! One show, with its seasons, its artwork and its stored metadata.

use std::collections::BTreeMap;

use anyhow::Result;
use rusqlite::{params, Connection};

use kroma_domain::{MediaItem, Metadata};

use super::shows::{representative_video, row_to_show_bare};
use super::{OptionalExtension, Season, ShowDetail};
use crate::art_beside::season_of;
use crate::{
    attach_files_batch, parse_metadata, row_to_item, season_casts, season_gaps, Pool, Statements,
    ITEM_COLS,
};

pub fn show_title(pool: &Pool, id: &str) -> Result<Option<String>> {
    pool.query_optional("SELECT title FROM shows WHERE id = ?1", params![id], |r| {
        r.get(0)
    })
}

/// Whether an episode of the season a [`season_id`](crate::art_beside::season_id)
/// names is on disk.
pub fn season_on_disk(pool: &Pool, id: &str) -> Result<bool> {
    let Some((show, number)) = season_of(id) else {
        return Ok(false);
    };
    pool.query_row(
        "SELECT EXISTS(SELECT 1 FROM items \
         WHERE show_id = ?1 AND season = ?2 AND absent_since IS NULL)",
        params![show, number],
        |r| r.get(0),
    )
}

/// `metadata.posterUrl`, when enrichment found one.
pub fn show_poster_art(pool: &Pool, id: &str) -> Result<Option<String>> {
    Ok(show_metadata(pool, id)?.and_then(|m| m.poster_url))
}

const SHOW_METADATA: &str = "SELECT metadata FROM shows WHERE id = ?1";

/// The show's full enrichment metadata, when one is stored.
pub fn show_metadata(pool: &Pool, id: &str) -> Result<Option<Metadata>> {
    pool.query_optional(SHOW_METADATA, params![id], |r| r.get(0))
        .map(|raw: Option<Option<String>>| parse_metadata(raw.flatten()))
}

pub fn get_show(pool: &Pool, id: &str) -> Result<Option<ShowDetail>> {
    let conn = pool.get()?;
    let show = conn
        .query_row(
            "SELECT id,title,year,library,added_at,metadata FROM shows WHERE id = ?1",
            params![id],
            row_to_show_bare,
        )
        .optional()?;
    let Some(mut show) = show else {
        return Ok(None);
    };

    let episodes = episodes_on_disk(&conn, id)?;
    show.episode_count = episodes.len() as u32;
    let mut seasons = by_season(episodes);
    fill_seasons(pool, id, &mut seasons)?;
    show.season_count = seasons.len() as u32;
    show.video = representative_video(&conn, id)?;
    Ok(Some(ShowDetail { show, seasons }))
}

fn episodes_on_disk(conn: &Connection, show_id: &str) -> Result<Vec<MediaItem>> {
    let mut episodes: Vec<MediaItem> = conn.query_map(
        &format!(
            "SELECT {ITEM_COLS} FROM items WHERE show_id = ?1 AND absent_since IS NULL \
             ORDER BY season, episode",
        ),
        params![show_id],
        row_to_item,
    )?;
    attach_files_batch(conn, &mut episodes)?;
    Ok(episodes)
}

fn by_season(episodes: Vec<MediaItem>) -> Vec<Season> {
    let mut seasons: BTreeMap<u32, Season> = BTreeMap::new();
    for episode in episodes {
        let number = episode.season.unwrap_or(0);
        let season = seasons.entry(number).or_insert_with(|| Season {
            number,
            ..Season::default()
        });
        season.episodes.push(episode);
    }
    seasons.into_values().collect()
}

fn fill_seasons(pool: &Pool, show_id: &str, seasons: &mut [Season]) -> Result<()> {
    let mut casts = season_casts(pool, show_id)?;
    let mut gaps = season_gaps(pool, show_id)?;
    for season in seasons {
        season.cast = casts.remove(&season.number).unwrap_or_default();
        season.missing = gaps.remove(&season.number).unwrap_or_default();
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::media::test_support::*;
    use kroma_domain::CastMember;

    #[test]
    fn get_show_groups_seasons_and_attaches_cast() {
        let p = pool();
        {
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
            for (id, s, e) in [("e1", 1, 1), ("e2", 1, 2), ("e3", 2, 1)] {
                conn.execute(
                    "INSERT INTO items (id,kind,title,container,library,show_id,season,episode,added_at) \
                     VALUES (?1,'episode','Ep','mkv','lib','s1',?2,?3,'t')",
                    params![id, s, e],
                )
                .unwrap();
            }
        }
        crate::set_season_cast(
            &p,
            "s1",
            1,
            &[CastMember {
                name: "Adam".into(),
                tmdb_id: None,
                character: Some("Mark".into()),
                profile_url: None,
            }],
        )
        .unwrap();

        let detail = get_show(&p, "s1").unwrap().unwrap();
        assert_eq!(detail.show.season_count, 2);
        assert_eq!(detail.show.episode_count, 3);
        assert_eq!(detail.seasons.len(), 2);
        assert_eq!(detail.seasons[0].number, 1);
        assert_eq!(detail.seasons[0].episodes.len(), 2);
        assert_eq!(detail.seasons[0].cast.len(), 1);
        assert_eq!(detail.seasons[0].cast[0].name, "Adam");
        assert_eq!(detail.seasons[1].number, 2);
        assert_eq!(detail.seasons[1].episodes.len(), 1);
        assert!(detail.seasons[1].cast.is_empty());

        assert!(get_show(&p, "missing").unwrap().is_none());
        assert_eq!(show_title(&p, "s1").unwrap().as_deref(), Some("Show"));
        assert!(show_title(&p, "missing").unwrap().is_none());
    }

    #[test]
    fn a_shows_poster_comes_from_its_stored_metadata() {
        let p = pool();
        {
            let conn = p.get().unwrap();
            conn.execute(
                "INSERT INTO libraries (id,name,kind,path,added_at) VALUES ('lib','L','shows','/x','t')",
                [],
            )
            .unwrap();
            conn.execute(
                "INSERT INTO shows (id,library,title,added_at,metadata) VALUES ('s1','lib','Show','t',?1)",
                params![
                    r#"{"tmdbId":1,"tmdbUrl":"x","genres":[],"posterUrl":"/art/poster.jpg"}"#
                ],
            )
            .unwrap();
            conn.execute(
                "INSERT INTO shows (id,library,title,added_at,metadata) VALUES ('s2','lib','Bare','t',?1)",
                params![r#"{"tmdbId":2,"tmdbUrl":"x","genres":[]}"#],
            )
            .unwrap();
            conn.execute(
                "INSERT INTO shows (id,library,title,added_at) VALUES ('s3','lib','Raw','t')",
                [],
            )
            .unwrap();
        }
        assert_eq!(
            show_poster_art(&p, "s1").unwrap().as_deref(),
            Some("/art/poster.jpg")
        );
        assert!(show_poster_art(&p, "s2").unwrap().is_none());
        assert!(show_poster_art(&p, "s3").unwrap().is_none());
        assert!(show_poster_art(&p, "missing").unwrap().is_none());
    }

    #[test]
    fn a_season_is_on_disk_while_one_of_its_episodes_is() {
        let p = pool();
        p.get()
            .unwrap()
            .execute_batch(
                "INSERT INTO libraries (id,name,kind,path,added_at) VALUES ('lib','L','shows','/x','t');
                 INSERT INTO shows (id,library,title,added_at) VALUES ('s1','lib','Show','t');
                 INSERT INTO items (id,kind,title,container,library,added_at,show_id,season,episode,absent_since)
                   VALUES ('e1','episode','E','mkv','lib','t','s1',1,1,NULL),
                          ('e2','episode','E','mkv','lib','t','s1',2,1,5);",
            )
            .unwrap();

        assert!(season_on_disk(&p, "s1:1").unwrap());
        assert!(!season_on_disk(&p, "s1:2").unwrap());
        assert!(!season_on_disk(&p, "s1").unwrap());
    }

    #[test]
    fn an_episode_with_no_season_sits_first_beside_the_specials() {
        let p = pool();
        p.get()
            .unwrap()
            .execute_batch(
                "INSERT INTO libraries (id,name,kind,path,added_at) VALUES ('lib','L','shows','/x','t');
                 INSERT INTO shows (id,library,title,added_at) VALUES ('s1','lib','Show','t');
                 INSERT INTO items (id,kind,title,container,library,added_at,show_id,season,episode)
                   VALUES ('e1','episode','E','mkv','lib','t','s1',1,1),
                          ('special','episode','E','mkv','lib','t','s1',0,1),
                          ('loose','episode','E','mkv','lib','t','s1',NULL,NULL);",
            )
            .unwrap();

        let seasons = get_show(&p, "s1").unwrap().unwrap().seasons;

        let ids = |season: &Season| -> Vec<String> {
            season.episodes.iter().map(|e| e.id.clone()).collect()
        };
        assert_eq!(
            (seasons[0].number, ids(&seasons[0])),
            (0, vec!["loose".into(), "special".into()])
        );
        assert_eq!(
            (seasons[1].number, ids(&seasons[1])),
            (1, vec!["e1".into()])
        );
    }

    #[test]
    fn a_season_lists_the_episodes_it_misses() {
        let p = pool();
        p.get()
            .unwrap()
            .execute_batch(
                "INSERT INTO libraries (id,name,kind,path,added_at) VALUES ('lib','L','shows','/x','t');
                 INSERT INTO shows (id,library,title,added_at) VALUES ('s1','lib','Show','t');
                 INSERT INTO items (id,kind,title,container,library,added_at,show_id,season,episode)
                   VALUES ('e1','episode','E','mkv','lib','t','s1',1,1);",
            )
            .unwrap();
        let listed = [1, 2].map(|episode| kroma_domain::ListedEpisode {
            episode,
            title: None,
            overview: None,
            air_date: None,
            still_url: None,
        });
        crate::replace_episode_guide(&p, "s1", 1, &listed).unwrap();

        let seasons = get_show(&p, "s1").unwrap().unwrap().seasons;

        let missing: Vec<u32> = seasons[0].missing.iter().map(|gap| gap.episode).collect();
        assert_eq!(missing, [2]);
    }
}
