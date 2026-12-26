//! The watch aggregates the dashboard panels read off the play log.

use std::collections::HashMap;

use anyhow::Result;
use kroma_domain::{
    HistoryRow, MostWatchedColumn, MostWatchedEntry, TopUser, WatchKind, WatchTotals,
};
use rusqlite::{Connection, Row, params};

use super::time_watched::TIME_WATCHED;
use crate::art_beside::kept_url;
use crate::{Pool, Statements};

// Enough groups that a per-kind ranking is never starved by another kind's
// long tail, and few enough that one window cannot page the whole catalog in.
const GROUP_SCAN_LIMIT: i64 = 2_000;

const MOST_WATCHED_SQL: &str = concat!(
    "WITH rolled AS ( \
       SELECT COALESCE('show:' || h.show_title, h.item_id, 'title:' || h.title) AS group_id, \
              h.item_id AS item_id, i.show_id AS show_id, \
              COALESCE(ts.title, s.title, h.show_title, ti.title, i.title, h.title) AS title, \
              h.kind AS kind, \
              COALESCE(ts.year, s.year, ti.year, i.year) AS year, \
              COALESCE(",
    kept_url!("show", "i.show_id", "poster"),
    ", ms.poster_url, json_extract(s.metadata,'$.posterUrl'), ",
    kept_url!("item", "h.item_id", "poster"),
    ", mi.poster_url, json_extract(i.metadata,'$.posterUrl')) AS poster_url, \
              COALESCE(h.user_id, h.username) AS who \
       FROM play_history h \
       LEFT JOIN items i ON i.id = h.item_id \
       LEFT JOIN shows s ON s.id = i.show_id \
       LEFT JOIN title_shown ts ON ts.subject_kind = 'show' AND ts.subject_id = i.show_id \
       LEFT JOIN title_shown ti ON ti.subject_kind = 'item' AND ti.subject_id = h.item_id \
       LEFT JOIN metadata_core ms \
         ON ms.subject_kind = 'show' AND ms.subject_id = i.show_id \
       LEFT JOIN metadata_core mi \
         ON mi.subject_kind = 'item' AND mi.subject_id = h.item_id \
       WHERE h.ended_at >= ?1 AND (?2 IS NULL OR h.user_id = ?2) \
     ) \
     SELECT COALESCE(MAX(show_id), MIN(item_id), group_id), MIN(title), kind, \
            MAX(year), MAX(poster_url), COUNT(*), COUNT(DISTINCT who) \
     FROM rolled GROUP BY group_id, kind \
     ORDER BY 6 DESC, 2 ASC LIMIT ?3"
);

/// Per-account watch aggregates since `since` (unix-seconds), most time first.
/// Every account is listed, an account that watched nothing in the window
/// included, and a play logged against an account since deleted keeps the name
/// it had rather than vanishing.
pub fn top_users(pool: &Pool, since: i64, limit: usize) -> Result<Vec<TopUser>> {
    let conn = pool.get()?;
    let mut board = Board::of(accounts(&conn)?);
    let mut watched = conn.prepare(&format!(
        "SELECT COALESCE(h.user_id,h.username,'?'), MAX(h.user_id), \
                COALESCE(MAX(h.username),'?'), h.kind, COUNT(*), SUM({TIME_WATCHED}) \
         FROM play_history h LEFT JOIN items i ON i.id = h.item_id \
         WHERE h.ended_at >= ?1 GROUP BY 1, h.kind"
    ))?;
    for row in watched.query_map(params![since], watched_row)? {
        board.tally(row?);
    }
    Ok(board.ranked(limit))
}

struct Watched {
    who: String,
    user_id: Option<String>,
    username: String,
    played: Played,
}

#[derive(Clone, Copy)]
struct Played {
    kind: WatchKind,
    plays: i64,
    ms: i64,
}

struct Board {
    ranked: Vec<TopUser>,
    seat: HashMap<String, usize>,
}

impl Board {
    fn of(ranked: Vec<TopUser>) -> Self {
        let seat = ranked
            .iter()
            .enumerate()
            .filter_map(|(i, u)| u.user_id.clone().map(|id| (id, i)))
            .collect();
        Self { ranked, seat }
    }

    fn tally(&mut self, row: Watched) {
        let ranked = &mut self.ranked;
        let at = *self.seat.entry(row.who).or_insert_with(|| {
            ranked.push(unranked(row.username, row.user_id, None));
            ranked.len() - 1
        });
        credit(&mut ranked[at], row.played);
    }

    fn ranked(mut self, limit: usize) -> Vec<TopUser> {
        self.ranked.sort_by(|a, b| {
            b.watched_ms
                .cmp(&a.watched_ms)
                .then_with(|| a.username.cmp(&b.username))
        });
        self.ranked.truncate(limit);
        self.ranked
    }
}

fn unranked(username: String, user_id: Option<String>, avatar_url: Option<String>) -> TopUser {
    TopUser {
        username,
        user_id,
        avatar_url,
        plays: 0,
        watched_ms: 0,
        films_ms: 0,
        tv_ms: 0,
        by_kind: WatchTotals::default(),
    }
}

fn accounts(conn: &Connection) -> Result<Vec<TopUser>> {
    Ok(
        conn.query_map("SELECT id,username,avatar_url FROM users", [], |r| {
            Ok(unranked(r.get(1)?, Some(r.get(0)?), r.get(2)?))
        })?,
    )
}

fn watched_row(r: &Row<'_>) -> rusqlite::Result<Watched> {
    Ok(Watched {
        who: r.get(0)?,
        user_id: r.get(1)?,
        username: r.get(2)?,
        played: Played {
            kind: WatchKind::from_media_kind(&r.get::<_, String>(3)?),
            plays: r.get(4)?,
            ms: r.get(5)?,
        },
    })
}

fn credit(user: &mut TopUser, played: Played) {
    user.plays += played.plays;
    user.watched_ms += played.ms;
    user.by_kind.add(played.kind, played.ms);
    user.films_ms = user.by_kind.movie;
    user.tv_ms = user.by_kind.tv;
}

/// Raw history rows since `since` (unix-seconds), oldest first.
pub fn history_since(
    pool: &Pool,
    since: i64,
    user: Option<&str>,
    kind: Option<WatchKind>,
) -> Result<Vec<HistoryRow>> {
    let rows: Result<Vec<HistoryRow>> = pool.query_map(
        &format!(
            "SELECT h.ended_at,h.kind,{TIME_WATCHED} \
             FROM play_history h LEFT JOIN items i ON i.id = h.item_id \
             WHERE h.ended_at >= ?1 AND (?2 IS NULL OR h.user_id = ?2) ORDER BY h.ended_at"
        ),
        params![since, user],
        |r| {
            Ok(HistoryRow {
                ended_at: r.get(0)?,
                kind: WatchKind::from_media_kind(&r.get::<_, String>(1)?),
                watched_ms: r.get(2)?,
            })
        },
    );
    let mut rows = rows?;
    rows.retain(|row| kind.is_none_or(|wanted| row.kind == wanted));
    Ok(rows)
}

fn most_watched_entry(r: &Row<'_>) -> rusqlite::Result<MostWatchedEntry> {
    Ok(MostWatchedEntry {
        item_id: r.get(0)?,
        title: r.get(1)?,
        kind: WatchKind::from_media_kind(&r.get::<_, String>(2)?),
        year: r.get(3)?,
        poster_url: r.get(4)?,
        plays: r.get(5)?,
        viewers: r.get(6)?,
    })
}

/// The titles played most since `since` (unix-seconds), `per_kind` of them per
/// column, most plays first. Episodes roll up into the series they belong to,
/// and every kind gets a column even when nobody watched it.
pub fn most_watched(
    pool: &Pool,
    since: i64,
    user: Option<&str>,
    per_kind: usize,
) -> Result<Vec<MostWatchedColumn>> {
    let entries: Vec<MostWatchedEntry> = pool.query_map(
        MOST_WATCHED_SQL,
        params![since, user, GROUP_SCAN_LIMIT],
        most_watched_entry,
    )?;
    let column = |kind| MostWatchedColumn {
        kind,
        entries: entries
            .iter()
            .filter(|entry| entry.kind == kind)
            .take(per_kind)
            .cloned()
            .collect(),
    };
    Ok(WatchKind::ALL.into_iter().map(column).collect())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::admin::play_history::record_play;
    use crate::admin::test_support::*;
    use crate::art_beside::POSTER;
    use crate::metadata_core::{ITEM, SHOW};
    use crate::testing::keep_beside;
    use crate::title_edits::{self, Title};
    use kroma_domain::PlayRecord;
    use kroma_domain::title_edit::TitleEdit;

    fn watched(pool: &Pool, user: &str, username: &str, item: &str, kind: &str, ms: i64) {
        record_play(
            pool,
            &PlayRecord {
                item_id: Some(item.into()),
                ..play(user, username, item, kind, ms)
            },
        )
        .unwrap();
    }

    fn episode_of(pool: &Pool, user: &str, username: &str, item: &str, show_title: &str) {
        record_play(
            pool,
            &PlayRecord {
                item_id: Some(item.into()),
                show_title: Some(show_title.into()),
                ..play(user, username, item, "episode", 1_000)
            },
        )
        .unwrap();
    }

    fn column(columns: &[MostWatchedColumn], kind: WatchKind) -> &MostWatchedColumn {
        columns.iter().find(|c| c.kind == kind).unwrap()
    }

    fn seed_poster(pool: &Pool, subject_kind: &str, subject_id: &str, url: &str) {
        pool.execute(
            "INSERT INTO metadata_core (subject_kind,subject_id,poster_url,updated_at) \
                 VALUES (?1,?2,?3,0)",
            rusqlite::params![subject_kind, subject_id, url],
        )
        .unwrap();
    }

    #[test]
    fn what_a_deleted_account_watched_is_counted_under_its_name_alone() {
        let p = pool();
        seed_user(&p, "u1", "alice", None);
        watched(&p, "u1", "alice", "dune", "movie", 60_000);
        watched(&p, "u1", "alice", "ep1", "episode", 30_000);
        p.sql("UPDATE play_history SET user_id = NULL; DELETE FROM users;");

        let top = top_users(&p, 0, 10).unwrap();

        assert_eq!(top.len(), 1);
        assert_eq!(
            (top[0].username.as_str(), &top[0].user_id),
            ("alice", &None)
        );
        assert_eq!(top[0].watched_ms, 90_000);
    }

    #[test]
    fn the_panel_ranks_accounts_by_time_watched() {
        let p = pool();
        seed_user(&p, "u1", "alice", Some("/avatars/alice.webp"));
        seed_user(&p, "u2", "bob", None);
        watched(&p, "u1", "alice", "dune", "movie", 60_000);
        watched(&p, "u1", "alice", "ep1", "episode", 30_000);
        watched(&p, "u2", "bob", "dune", "movie", 10_000);

        let top = top_users(&p, 0, 10).unwrap();

        assert_eq!(top.len(), 2);
        assert_eq!(top[0].username, "alice");
        assert_eq!(top[0].user_id.as_deref(), Some("u1"));
        assert_eq!(top[0].avatar_url.as_deref(), Some("/avatars/alice.webp"));
        assert_eq!(top[0].plays, 2);
        assert_eq!(top[0].watched_ms, 90_000);
        assert_eq!(top[0].films_ms, 60_000);
        assert_eq!(top[0].tv_ms, 30_000);
        assert!(
            top_users(&p, 1_000, 10)
                .unwrap()
                .iter()
                .all(|u| u.plays == 0)
        );
    }

    #[test]
    fn a_card_carries_every_kind_including_the_ones_at_zero() {
        let p = pool();
        seed_user(&p, "u1", "alice", None);
        watched(&p, "u1", "alice", "clip", "video", 5_000);

        let top = top_users(&p, 0, 10).unwrap();

        assert_eq!(
            top[0].by_kind,
            WatchTotals {
                movie: 0,
                tv: 5_000
            }
        );
        assert_eq!(top[0].by_kind.tv, 5_000);
    }

    #[test]
    fn an_account_that_watched_nothing_still_appears_with_zeroes() {
        let p = pool();
        seed_user(&p, "u1", "alice", None);
        seed_user(&p, "u2", "bob", None);
        watched(&p, "u1", "alice", "dune", "movie", 60_000);

        let top = top_users(&p, 0, 10).unwrap();

        let bob = top.iter().find(|u| u.username == "bob").unwrap();
        assert_eq!(bob.plays, 0);
        assert_eq!((bob.watched_ms, bob.films_ms, bob.tv_ms), (0, 0, 0));
        assert_eq!(bob.by_kind, WatchTotals::default());
    }

    #[test]
    fn a_play_by_an_account_since_deleted_keeps_the_name_it_had() {
        let p = pool();
        watched(&p, "gone", "ghost", "dune", "movie", 42_000);

        let top = top_users(&p, 0, 10).unwrap();

        assert_eq!(top.len(), 1);
        assert_eq!(
            (top[0].username.as_str(), top[0].user_id.as_deref()),
            ("ghost", Some("gone"))
        );
        assert_eq!(top[0].watched_ms, 42_000);
        assert!(top[0].avatar_url.is_none());
    }

    #[test]
    fn the_chart_reads_one_account_or_one_kind_at_a_time() {
        let p = pool();
        watched(&p, "u1", "alice", "dune", "movie", 60_000);
        watched(&p, "u1", "alice", "ep1", "episode", 30_000);
        watched(&p, "u2", "bob", "arrival", "movie", 10_000);

        let everyone = history_since(&p, 0, None, None).unwrap();

        assert_eq!(everyone.len(), 3);
        assert_eq!(history_since(&p, 0, Some("u1"), None).unwrap().len(), 2);
        assert_eq!(
            history_since(&p, 0, None, Some(WatchKind::Tv))
                .unwrap()
                .iter()
                .map(|r| r.watched_ms)
                .collect::<Vec<_>>(),
            [30_000]
        );
        assert_eq!(
            history_since(&p, 0, None, Some(WatchKind::Movie))
                .unwrap()
                .len(),
            2
        );
        assert!(history_since(&p, 1_000, None, None).unwrap().is_empty());
    }

    #[test]
    fn a_series_is_one_entry_rather_than_one_per_episode() {
        let p = pool();
        seed_show(&p, "sev", "lib-tv", "Severance", 2022);
        seed_episode(&p, "ep1", "sev", "lib-tv", "Good News About Hell");
        seed_episode(&p, "ep2", "sev", "lib-tv", "Half Loop");
        seed_movie(&p, "dune", "lib-films", "Dune", 2021);
        episode_of(&p, "u1", "alice", "ep1", "Severance");
        episode_of(&p, "u1", "alice", "ep2", "Severance");
        episode_of(&p, "u2", "bob", "ep2", "Severance");
        watched(&p, "u1", "alice", "dune", "movie", 1_000);

        let columns = most_watched(&p, 0, None, 10).unwrap();

        let tv = &column(&columns, WatchKind::Tv).entries;
        assert_eq!(tv.len(), 1);
        assert_eq!(tv[0].title, "Severance");
        assert_eq!(tv[0].item_id, "sev");
        assert_eq!(tv[0].year, Some(2022));
        assert_eq!(tv[0].plays, 3);
        let films = &column(&columns, WatchKind::Movie).entries;
        assert_eq!(films[0].item_id, "dune");
        assert_eq!(films[0].year, Some(2021));
    }

    #[test]
    fn two_sessions_by_one_account_are_two_plays_and_one_viewer() {
        let p = pool();
        seed_movie(&p, "dune", "lib-films", "Dune", 2021);
        watched(&p, "u1", "alice", "dune", "movie", 1_000);
        watched(&p, "u1", "alice", "dune", "movie", 2_000);
        watched(&p, "u2", "bob", "dune", "movie", 3_000);

        let columns = most_watched(&p, 0, None, 10).unwrap();

        let films = &column(&columns, WatchKind::Movie).entries;
        assert_eq!(films[0].plays, 3);
        assert_eq!(films[0].viewers, 2);
    }

    #[test]
    fn a_kind_nobody_watched_keeps_its_column() {
        let p = pool();
        watched(&p, "u1", "alice", "dune", "movie", 1_000);

        let columns = most_watched(&p, 0, None, 10).unwrap();

        assert_eq!(
            columns.iter().map(|c| c.kind).collect::<Vec<_>>(),
            WatchKind::ALL
        );
        assert!(column(&columns, WatchKind::Tv).entries.is_empty());
    }

    #[test]
    fn the_panel_reads_one_account_at_a_time() {
        let p = pool();
        seed_movie(&p, "dune", "lib-films", "Dune", 2021);
        seed_movie(&p, "arrival", "lib-films", "Arrival", 2016);
        watched(&p, "u1", "alice", "dune", "movie", 1_000);
        watched(&p, "u2", "bob", "arrival", "movie", 1_000);

        let columns = most_watched(&p, 0, Some("u1"), 10).unwrap();

        let films = &column(&columns, WatchKind::Movie).entries;
        assert_eq!(films.len(), 1);
        assert_eq!(films[0].item_id, "dune");
        assert_eq!(films[0].title, "Dune");
    }

    #[test]
    fn a_column_stops_at_the_length_the_panel_asked_for() {
        let p = pool();
        for title in ["a", "b", "c"] {
            seed_movie(&p, title, "lib-films", title, 2020);
            watched(&p, "u1", "alice", title, "movie", 1_000);
        }

        let columns = most_watched(&p, 0, None, 2).unwrap();

        assert_eq!(column(&columns, WatchKind::Movie).entries.len(), 2);
    }

    #[test]
    fn an_entry_carries_the_artwork_the_catalogue_holds_for_it() {
        let p = pool();
        seed_movie(&p, "dune", "lib-films", "Dune", 2021);
        seed_poster(&p, "item", "dune", "/api/images/dune.webp");
        watched(&p, "u1", "alice", "dune", "movie", 1_000);

        let columns = most_watched(&p, 0, None, 10).unwrap();

        assert_eq!(
            column(&columns, WatchKind::Movie).entries[0]
                .poster_url
                .as_deref(),
            Some("/api/images/dune.webp")
        );
    }

    #[test]
    fn a_series_carries_the_shows_artwork_rather_than_an_episodes() {
        let p = pool();
        seed_show(&p, "sev", "lib-tv", "Severance", 2022);
        seed_episode(&p, "ep1", "sev", "lib-tv", "Good News About Hell");
        seed_poster(&p, "show", "sev", "/api/images/severance.webp");
        seed_poster(&p, "item", "ep1", "/api/images/episode.webp");
        episode_of(&p, "u1", "alice", "ep1", "Severance");

        let columns = most_watched(&p, 0, None, 10).unwrap();

        assert_eq!(
            column(&columns, WatchKind::Tv).entries[0]
                .poster_url
                .as_deref(),
            Some("/api/images/severance.webp")
        );
    }

    #[test]
    fn an_entry_carries_the_name_and_year_written_for_it_and_the_poster_kept_beside_it() {
        let p = pool();
        seed_movie(&p, "trip", "lib-films", "summer.trip", 2019);
        seed_show(&p, "sev", "lib-tv", "severance", 2022);
        seed_episode(&p, "ep1", "sev", "lib-tv", "Good News About Hell");
        seed_poster(&p, "show", "sev", "/api/images/severance.webp");
        let film = TitleEdit {
            title: Some("Summer Trip".into()),
            year: Some(2018),
            ..Default::default()
        };
        title_edits::write(
            &p,
            Title {
                kind: ITEM,
                id: "trip",
            },
            &film,
        )
        .unwrap();
        let show = TitleEdit {
            title: Some("Severance".into()),
            ..Default::default()
        };
        title_edits::write(
            &p,
            Title {
                kind: SHOW,
                id: "sev",
            },
            &show,
        )
        .unwrap();
        keep_beside(&p, &[(ITEM, "trip", POSTER), (SHOW, "sev", POSTER)]);
        watched(&p, "u1", "alice", "trip", "movie", 1_000);
        episode_of(&p, "u1", "alice", "ep1", "severance");

        let columns = most_watched(&p, 0, None, 10).unwrap();

        let film = &column(&columns, WatchKind::Movie).entries[0];
        assert_eq!(film.title, "Summer Trip");
        assert_eq!(film.year, Some(2018));
        assert_eq!(
            film.poster_url.as_deref(),
            Some("/api/images/beside-trip-poster.webp")
        );
        let series = &column(&columns, WatchKind::Tv).entries[0];
        assert_eq!(series.title, "Severance");
        assert_eq!(
            series.poster_url.as_deref(),
            Some("/api/images/beside-sev-poster.webp")
        );
    }

    #[test]
    fn a_title_the_catalogue_has_no_art_for_carries_no_poster() {
        let p = pool();
        seed_movie(&p, "dune", "lib-films", "Dune", 2021);
        watched(&p, "u1", "alice", "dune", "movie", 1_000);

        let columns = most_watched(&p, 0, None, 10).unwrap();

        assert!(
            column(&columns, WatchKind::Movie).entries[0]
                .poster_url
                .is_none()
        );
    }
}
