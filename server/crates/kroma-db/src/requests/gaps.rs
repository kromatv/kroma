//! Library-scan gaps: aired episodes a show on disk is missing.

use anyhow::Result;
use rusqlite::{Connection, Row, params};

use crate::{Pool, Statements};
use kroma_domain::{CalendarEntry, RequestKind};

/// The aired episodes one show on disk is missing.
pub struct ShowGaps<'a> {
    pub show_id: &'a str,
    pub tmdb_id: u64,
    pub title: &'a str,
    pub poster_url: Option<&'a str>,
    /// Each as (season, episode, air date).
    pub episodes: &'a [(u32, u32, Option<String>)],
}

/// Replace one show's library-scan gaps in one transaction; no episode clears
/// the show.
pub fn replace_show_gaps(pool: &Pool, gaps: &ShowGaps<'_>, now_ms: i64) -> Result<()> {
    let mut conn = pool.get()?;
    let tx = conn.transaction()?;
    tx.execute(
        "DELETE FROM library_gaps WHERE show_id = ?1",
        params![gaps.show_id],
    )?;
    for (season, episode, air_date) in gaps.episodes {
        tx.execute(
            "INSERT INTO library_gaps (show_id, tmdb_id, title, poster_url, season, episode, air_date, detected_at) \
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
            params![
                gaps.show_id,
                gaps.tmdb_id as i64,
                gaps.title,
                gaps.poster_url,
                season,
                episode,
                air_date,
                now_ms
            ],
        )?;
    }
    tx.commit()?;
    Ok(())
}

/// Library-scan gaps as [`CalendarEntry`] with `request_id = None` — they are not
/// requests yet. Each comes with the id of its show. Shows that are monitored, or
/// have an open request, are left out, since their own ledger already tracks them.
pub fn library_gaps_list(
    conn: &Connection,
    limit: usize,
) -> rusqlite::Result<Vec<(String, CalendarEntry)>> {
    conn.query_map(
        "SELECT g.show_id, g.tmdb_id, g.title, g.poster_url, g.season, g.episode, g.air_date \
         FROM library_gaps g \
         WHERE NOT EXISTS ( \
             SELECT 1 FROM requests r \
             WHERE r.tmdb_id = g.tmdb_id AND r.kind = 'show' \
               AND r.status NOT IN ('denied', 'failed') \
         ) \
         AND NOT EXISTS ( \
             SELECT 1 FROM monitored m WHERE m.kind = 'show' AND m.tmdb_id = g.tmdb_id \
         ) \
         ORDER BY g.title ASC, g.season ASC, g.episode ASC LIMIT ?1",
        params![limit as i64],
        gap_row,
    )
}

fn gap_row(r: &Row<'_>) -> rusqlite::Result<(String, CalendarEntry)> {
    let entry = CalendarEntry {
        request_id: None,
        tmdb_id: r.get::<_, i64>(1)? as u64,
        kind: RequestKind::Show,
        title: r.get(2)?,
        year: None,
        poster_url: r.get(3)?,
        season: r.get(4)?,
        episode: r.get(5)?,
        episode_title: None,
        air_date: r.get(6)?,
        status: "missing".into(),
    };
    Ok((r.get(0)?, entry))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::requests::tests::*;
    use crate::requests::{episodes_present, insert_request, set_request_status};
    use kroma_domain::RequestStatus;

    fn entries(rows: Vec<(String, CalendarEntry)>) -> Vec<CalendarEntry> {
        rows.into_iter().map(|(_, entry)| entry).collect()
    }

    type Episodes<'a> = &'a [(u32, u32, Option<String>)];

    fn missing<'a>(
        show_id: &'a str,
        (tmdb_id, title): (u64, &'a str),
        episodes: Episodes<'a>,
    ) -> ShowGaps<'a> {
        ShowGaps {
            show_id,
            tmdb_id,
            title,
            poster_url: None,
            episodes,
        }
    }

    fn found(pool: &Pool, gaps: ShowGaps<'_>) {
        replace_show_gaps(pool, &gaps, 1).unwrap();
    }

    #[test]
    fn replace_show_gaps_rewrites_only_that_show() {
        let p = pool();
        seed_show(&p, "s1");
        seed_show(&p, "s2");
        found(&p, missing("s1", (1, "Alpha"), &[gap(1, 1, "2020-01-01")]));
        found(&p, missing("s2", (2, "Beta"), &[gap(1, 1, "2020-01-01")]));

        found(&p, missing("s1", (1, "Alpha"), &[gap(2, 5, "2021-02-02")]));
        let conn = p.get().unwrap();
        let rows = entries(library_gaps_list(&conn, 50).unwrap());
        assert_eq!(rows.len(), 2);
        let alpha = rows.iter().find(|r| r.title == "Alpha").unwrap();
        assert_eq!((alpha.season, alpha.episode), (Some(2), Some(5)));
        assert!(rows.iter().any(|r| r.title == "Beta"));
    }

    #[test]
    fn replace_show_gaps_with_no_rows_clears_a_now_complete_show() {
        let p = pool();
        seed_show(&p, "s1");
        found(&p, missing("s1", (1, "Alpha"), &[gap(1, 1, "2020-01-01")]));
        found(&p, missing("s1", (1, "Alpha"), &[]));
        assert!(library_gaps_list(&p.get().unwrap(), 50).unwrap().is_empty());
    }

    #[test]
    fn library_gaps_list_reports_gaps_as_unrequested_missing_rows() {
        let p = pool();
        seed_show(&p, "s1");
        let third = [gap(1, 3, "2020-01-01")];
        let gaps = ShowGaps {
            poster_url: Some("/p.jpg"),
            ..missing("s1", (42, "Alpha"), &third)
        };
        found(&p, gaps);

        let rows = library_gaps_list(&p.get().unwrap(), 50).unwrap();
        assert_eq!(rows.len(), 1);
        let (show_id, r) = &rows[0];
        assert_eq!(show_id, "s1");
        assert!(r.request_id.is_none());
        assert_eq!(r.status, "missing");
        assert_eq!(r.tmdb_id, 42);
        assert_eq!(r.poster_url.as_deref(), Some("/p.jpg"));
        assert_eq!(r.air_date.as_deref(), Some("2020-01-01"));
    }

    #[test]
    fn library_gaps_list_hides_a_show_that_already_has_an_open_request() {
        let p = pool();
        seed_show(&p, "s1");
        found(&p, missing("s1", (42, "Alpha"), &[gap(1, 1, "2020-01-01")]));
        insert_request(&p, &new_req("r1", RequestKind::Show, 42, None), 1).unwrap();

        assert!(library_gaps_list(&p.get().unwrap(), 50).unwrap().is_empty());
    }

    #[test]
    fn library_gaps_list_shows_a_gap_again_once_its_request_is_denied() {
        let p = pool();
        seed_show(&p, "s1");
        found(&p, missing("s1", (42, "Alpha"), &[gap(1, 1, "2020-01-01")]));
        insert_request(&p, &new_req("r1", RequestKind::Show, 42, None), 1).unwrap();
        assert!(library_gaps_list(&p.get().unwrap(), 50).unwrap().is_empty());

        set_request_status(&p, "r1", RequestStatus::Denied, None, None, 2).unwrap();
        assert_eq!(library_gaps_list(&p.get().unwrap(), 50).unwrap().len(), 1);
    }

    #[test]
    fn library_gaps_list_ignores_a_movie_request_for_the_same_tmdb_id() {
        let p = pool();
        seed_show(&p, "s1");
        found(&p, missing("s1", (42, "Alpha"), &[gap(1, 1, "2020-01-01")]));
        insert_request(&p, &new_req("r1", RequestKind::Movie, 42, None), 1).unwrap();
        assert_eq!(library_gaps_list(&p.get().unwrap(), 50).unwrap().len(), 1);
    }

    #[test]
    fn library_gaps_list_sorts_by_title_then_episode_and_honours_the_limit() {
        let p = pool();
        seed_show(&p, "s1");
        seed_show(&p, "s2");
        found(&p, missing("s2", (2, "Beta"), &[gap(1, 1, "2020-01-01")]));
        found(
            &p,
            missing(
                "s1",
                (1, "Alpha"),
                &[gap(2, 1, "2020-01-01"), gap(1, 2, "2020-01-01")],
            ),
        );

        let conn = p.get().unwrap();
        let rows = entries(library_gaps_list(&conn, 50).unwrap());
        let seen: Vec<(String, Option<u32>, Option<u32>)> = rows
            .iter()
            .map(|r| (r.title.clone(), r.season, r.episode))
            .collect();
        assert_eq!(
            seen,
            vec![
                ("Alpha".into(), Some(1), Some(2)),
                ("Alpha".into(), Some(2), Some(1)),
                ("Beta".into(), Some(1), Some(1)),
            ]
        );
        assert_eq!(library_gaps_list(&conn, 2).unwrap().len(), 2);
    }

    #[test]
    fn the_calendar_and_episode_readers_error_when_their_tables_are_gone() {
        let pool = pool();
        let conn = pool.get().unwrap();
        pool.sql("DROP TABLE library_gaps; DROP TABLE items");

        assert!(library_gaps_list(&conn, 10).is_err());
        assert!(episodes_present(&conn, "s1").is_err());
    }
}
