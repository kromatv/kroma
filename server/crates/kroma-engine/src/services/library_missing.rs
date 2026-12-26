//! Library "missing" scan (Sonarr-style): diff TMDB's aired episode list against
//! what's on disk for every enriched show and record the gaps in `library_gaps`.
//! Best-effort and per-show isolated: a vanished TMDB id or transient error skips
//! that show, not the whole run. Only episodes with a past/today air date count
//! as missing; movies are out of scope (present or not, no partial state).

use std::collections::HashSet;

use anyhow::{anyhow, Result};

use kroma_module_host::HostStorage;

use crate::db::{self, Pool};
use crate::infra::metadata::discover::DiscoverRawDetail;
use crate::infra::metadata::title_detail::{keep_title_detail, TitleAsk};
use crate::infra::metadata::Reader;
use crate::model::Show;
use crate::services::jobs::now_ms;
use crate::services::requests::today_ymd;

// One missing episode: `(season, episode, air_date)`.
type Gap = (u32, u32, Option<String>);

#[derive(Debug, Default)]
pub struct MissingScanSummary {
    // Only counts shows with a TMDB id.
    pub shows: usize,
    pub with_gaps: usize,
    // Missing episodes need a past/today air date to count.
    pub episodes: usize,
}

/// Scan every library show, recording each one's missing aired episodes. Reports
/// progress + honours cancellation between shows (a full scan is a lot of TMDB
/// calls). Rewrites `library_gaps` per show, so a show that is now complete has
/// its rows cleared.
pub fn scan<S: HostStorage>(
    state: &S,
    progress: &dyn Fn(usize, usize),
    cancelled: &dyn Fn() -> bool,
) -> Result<MissingScanSummary> {
    let asked = Asked::by(state)?;
    let shows = db::list_shows(state.db(), None)?;
    let total = shows.len();
    let mut summary = MissingScanSummary::default();

    for (i, show) in shows.iter().enumerate() {
        if cancelled() {
            break;
        }
        progress(i, total);
        let Some(tmdb_id) = show.metadata.as_ref().map(|m| m.tmdb_id) else {
            continue; // not enriched yet no TMDB episode list to diff against
        };
        summary.shows += 1;
        let missing = asked.record(show, tmdb_id)?;
        summary.with_gaps += usize::from(missing > 0);
        summary.episodes += missing;
    }
    progress(total, total);
    Ok(summary)
}

struct Asked<'a, S> {
    state: &'a S,
    key: String,
    lang: String,
    today: String,
}

impl<'a, S: HostStorage> Asked<'a, S> {
    fn by(state: &'a S) -> Result<Self> {
        Ok(Self {
            state,
            key: state
                .secret("tmdb")
                .ok_or_else(|| anyhow!("TMDB is not configured"))?,
            lang: state.metadata_language(),
            today: today_ymd(),
        })
    }

    // How many episodes the show is missing. A show TMDB did not answer for keeps
    // the rows it had.
    fn record(&self, show: &Show, tmdb_id: u64) -> Result<usize> {
        let (poster, episodes) = match self.missing_of(&show.id, tmdb_id) {
            Ok(found) => found,
            Err(e) => {
                tracing::warn!(target: "library", show = %show.id, "missing scan failed: {e:#}");
                return Ok(0);
            }
        };
        // Rewrite even when empty, so a now-complete show is cleared.
        let gaps = db::ShowGaps {
            show_id: &show.id,
            tmdb_id,
            title: &show.title,
            poster_url: poster.as_deref(),
            episodes: &episodes,
        };
        db::replace_show_gaps(self.state.db(), &gaps, now_ms())?;
        Ok(episodes.len())
    }

    // The show's poster (for the gap rows), and its aired episodes not on disk.
    fn missing_of(&self, show_id: &str, tmdb_id: u64) -> Result<(Option<String>, Vec<Gap>)> {
        let ask = TitleAsk::show(&self.key, &self.lang, tmdb_id);
        let detail = read_show(self.state.db(), ask)?;
        let conn = self.state.db().get()?;
        let present: HashSet<(u32, u32)> =
            db::episodes_present(&conn, show_id)?.into_iter().collect();
        drop(conn);

        let reader = Reader::new(&self.key, &self.lang);
        let mut gaps: Vec<Gap> = Vec::new();
        // `detail.seasons` already excludes specials (season 0).
        for s in &detail.seasons {
            if season_on_disk(s.season, s.episode_count, &present) {
                continue;
            }
            for ep in reader.season(tmdb_id, s.season).episodes {
                let aired = ep.air_date.as_ref().is_some_and(|d| *d <= self.today);
                if aired && !present.contains(&(s.season, ep.episode)) {
                    gaps.push((s.season, ep.episode, ep.air_date));
                }
            }
        }
        Ok((detail.poster_url, gaps))
    }
}

fn read_show(pool: &Pool, ask: TitleAsk) -> Result<DiscoverRawDetail> {
    let detail = ask
        .read()
        .map_err(|()| anyhow!("TMDB lookup failed"))?
        .ok_or_else(|| anyhow!("show not found on TMDB"))?;
    keep_title_detail(pool, &ask, &detail);
    Ok(detail)
}

fn season_on_disk(season: u32, episode_count: u32, present: &HashSet<(u32, u32)>) -> bool {
    episode_count > 0 && (1..=episode_count).all(|episode| present.contains(&(season, episode)))
}

#[cfg(test)]
mod tests {
    use std::cell::RefCell;

    use super::*;
    use crate::test_support::{seed_show_episode, test_state, test_state_with_tmdb};

    #[derive(Default)]
    struct Progress(RefCell<Vec<(usize, usize)>>);

    impl Progress {
        fn record(&self) -> impl Fn(usize, usize) + '_ {
            move |done, total| self.0.borrow_mut().push((done, total))
        }
        fn seen(&self) -> Vec<(usize, usize)> {
            self.0.borrow().clone()
        }
    }

    fn never_cancelled() -> impl Fn() -> bool {
        || false
    }

    fn gap_rows(state: &crate::state::SharedState) -> i64 {
        state
            .db
            .value("SELECT COUNT(*) FROM library_gaps", [])
            .unwrap()
    }

    #[test]
    fn refuses_to_scan_without_tmdb() {
        let state = test_state();
        let progress = Progress::default();
        let err = scan(&state, &progress.record(), &never_cancelled()).unwrap_err();
        assert!(err.to_string().contains("TMDB is not configured"), "{err}");
        assert!(
            progress.seen().is_empty(),
            "nothing was scanned, so nothing to report"
        );
    }

    #[test]
    fn an_empty_library_is_a_clean_scan() {
        let state = test_state_with_tmdb("k");
        let progress = Progress::default();
        let summary = scan(&state, &progress.record(), &never_cancelled()).unwrap();

        assert_eq!(summary.shows, 0);
        assert_eq!(summary.with_gaps, 0);
        assert_eq!(summary.episodes, 0);
        assert_eq!(progress.seen().last().copied(), Some((0, 0)));
    }

    #[test]
    fn skips_a_show_that_has_not_been_enriched() {
        let state = test_state_with_tmdb("k");
        seed_show_episode(&state, "shw-1", "ep-1");
        let progress = Progress::default();

        let summary = scan(&state, &progress.record(), &never_cancelled()).unwrap();
        assert_eq!(
            summary.shows, 0,
            "an un-enriched show is not a scanned show"
        );
        assert_eq!(summary.episodes, 0);
        assert_eq!(gap_rows(&state), 0, "and it records no gaps for it");
    }

    #[test]
    fn reports_the_real_total_while_it_walks() {
        let state = test_state_with_tmdb("k");
        seed_show_episode(&state, "shw-1", "ep-1");
        seed_show_episode(&state, "shw-2", "ep-2");
        let progress = Progress::default();

        scan(&state, &progress.record(), &never_cancelled()).unwrap();
        let seen = progress.seen();
        assert!(seen.iter().all(|&(_, total)| total == 2), "{seen:?}");
        assert_eq!(seen.first().copied(), Some((0, 2)));
        assert_eq!(seen.last().copied(), Some((2, 2)));
    }

    #[test]
    fn stops_when_cancelled() {
        let state = test_state_with_tmdb("k");
        seed_show_episode(&state, "shw-1", "ep-1");
        let progress = Progress::default();

        let summary = scan(&state, &progress.record(), &|| true).unwrap();
        assert_eq!(summary.shows, 0);
        assert_eq!(gap_rows(&state), 0);
        assert_eq!(progress.seen(), vec![(1, 1)], "only the closing report");
    }

    use crate::test_support::FakeTmdb;

    fn tmdb_show(seasons: &[u32]) -> serde_json::Value {
        serde_json::json!({
            "name": "Show",
            "first_air_date": "2020-01-01",
            "poster_path": "/p.jpg",
            "seasons": seasons
                .iter()
                .map(|n| serde_json::json!({ "season_number": n }))
                .collect::<Vec<_>>(),
        })
    }

    fn tmdb_episodes(eps: &[(u32, Option<&str>)]) -> serde_json::Value {
        serde_json::json!({
            "episodes": eps
                .iter()
                .map(|(n, air)| serde_json::json!({ "episode_number": n, "air_date": air }))
                .collect::<Vec<_>>(),
        })
    }

    fn link_to_tmdb(state: &crate::state::SharedState, show_id: &str, tmdb_id: u64) {
        let mut meta: crate::model::Metadata = serde_json::from_str(
            r#"{"tmdbId":0,"title":"Show","overview":null,"genres":[],"tmdbUrl":"https://x/1"}"#,
        )
        .unwrap();
        meta.tmdb_id = tmdb_id;
        state
            .db
            .execute(
                &format!(
                    "UPDATE shows SET metadata = json('{}') WHERE id = '{show_id}'",
                    serde_json::to_string(&meta).unwrap()
                ),
                [],
            )
            .unwrap();
    }

    fn gaps(state: &crate::state::SharedState) -> Vec<(u32, u32)> {
        let conn = state.db.get().unwrap();
        let mut stmt = conn
            .prepare("SELECT season, episode FROM library_gaps ORDER BY season, episode")
            .unwrap();
        let rows = stmt.query_map([], |r| Ok((r.get(0)?, r.get(1)?))).unwrap();
        rows.map(|r| r.unwrap()).collect()
    }

    #[test]
    fn only_aired_episodes_that_are_absent_count_as_missing() {
        let state = test_state_with_tmdb("test-key");
        let (show, _ep) = seed_show_episode(&state, "shw-1", "ep-s1e1");
        link_to_tmdb(&state, &show, 1396);

        let _tmdb = FakeTmdb::start(|path| match path {
            "/tv/1396" => (200, tmdb_show(&[1])),
            "/tv/1396/season/1" => (
                200,
                tmdb_episodes(&[
                    (1, Some("2020-01-01")), // aired AND on disk -> not a gap
                    (2, Some("2020-01-08")), // aired, absent      -> a gap
                    (3, Some("2999-01-01")), // future             -> not yet
                    (4, None),               // undated            -> not yet
                ]),
            ),
            _ => (404, serde_json::json!({})),
        });

        let progress = Progress::default();
        let summary = scan(&state, &progress.record(), &never_cancelled()).unwrap();
        assert_eq!(summary.shows, 1);
        assert_eq!(summary.with_gaps, 1);
        assert_eq!(summary.episodes, 1);
        assert_eq!(gaps(&state), [(1, 2)]);
    }

    #[test]
    fn a_season_whose_files_cover_its_episode_count_is_not_fetched() {
        let state = test_state_with_tmdb("test-key");
        let (show, _ep) = seed_show_episode(&state, "shw-1", "ep-s1e1");
        link_to_tmdb(&state, &show, 1396);
        let _tmdb = FakeTmdb::start(|path| match path {
            "/tv/1396" => (
                200,
                serde_json::json!({
                    "name": "Show",
                    "seasons": [{ "season_number": 1, "episode_count": 1 }],
                }),
            ),
            _ => (500, serde_json::json!({})),
        });

        let summary = scan(&state, &Progress::default().record(), &never_cancelled()).unwrap();

        assert_eq!(summary.shows, 1);
        assert_eq!(summary.episodes, 0);
    }

    #[test]
    fn a_season_missing_a_file_is_still_fetched() {
        let state = test_state_with_tmdb("test-key");
        let (show, _ep) = seed_show_episode(&state, "shw-1", "ep-s1e1");
        link_to_tmdb(&state, &show, 1396);
        let _tmdb = FakeTmdb::start(|path| match path {
            "/tv/1396" => (
                200,
                serde_json::json!({
                    "name": "Show",
                    "seasons": [{ "season_number": 1, "episode_count": 2 }],
                }),
            ),
            "/tv/1396/season/1" => (
                200,
                tmdb_episodes(&[(1, Some("2020-01-01")), (2, Some("2020-01-08"))]),
            ),
            _ => (404, serde_json::json!({})),
        });

        scan(&state, &Progress::default().record(), &never_cancelled()).unwrap();

        assert_eq!(gaps(&state), [(1, 2)]);
    }

    #[test]
    fn a_show_that_is_complete_has_its_old_gaps_cleared() {
        let state = test_state_with_tmdb("test-key");
        let (show, _ep) = seed_show_episode(&state, "shw-1", "ep-s1e1");
        link_to_tmdb(&state, &show, 1396);

        {
            let _tmdb = FakeTmdb::start(|path| match path {
                "/tv/1396" => (200, tmdb_show(&[1])),
                _ => (
                    200,
                    tmdb_episodes(&[(1, Some("2020-01-01")), (2, Some("2020-01-08"))]),
                ),
            });
            scan(&state, &Progress::default().record(), &never_cancelled()).unwrap();
            assert_eq!(gaps(&state), [(1, 2)]);
        }

        let _tmdb = FakeTmdb::start(|path| match path {
            "/tv/1396" => (200, tmdb_show(&[1])),
            _ => (200, tmdb_episodes(&[(1, Some("2020-01-01"))])),
        });
        let summary = scan(&state, &Progress::default().record(), &never_cancelled()).unwrap();
        assert_eq!(summary.with_gaps, 0);
        assert!(
            gaps(&state).is_empty(),
            "a completed show is still reported as missing"
        );
    }

    #[test]
    fn a_show_tmdb_has_forgotten_skips_without_failing_the_run() {
        let state = test_state_with_tmdb("test-key");
        let (a, _) = seed_show_episode(&state, "shw-gone", "ep-a");
        let (b, _) = seed_show_episode(&state, "shw-ok", "ep-b");
        link_to_tmdb(&state, &a, 999_999);
        link_to_tmdb(&state, &b, 1396);

        let _tmdb = FakeTmdb::start(|path| match path {
            "/tv/1396" => (200, tmdb_show(&[1])),
            "/tv/1396/season/1" => (
                200,
                tmdb_episodes(&[(1, Some("2020-01-01")), (2, Some("2020-01-08"))]),
            ),
            _ => (404, serde_json::json!({})),
        });

        let summary = scan(&state, &Progress::default().record(), &never_cancelled()).unwrap();
        assert_eq!(summary.shows, 2);
        assert_eq!(summary.with_gaps, 1);
        assert_eq!(summary.episodes, 1);
    }

    #[test]
    fn a_gap_ledger_that_refuses_the_write_fails_the_scan_rather_than_reporting_it_clean() {
        let state = test_state_with_tmdb("test-key");
        let (show, _) = seed_show_episode(&state, "shw-1", "ep-1");
        link_to_tmdb(&state, &show, 1396);
        let _tmdb = FakeTmdb::start(|path| match path {
            "/tv/1396" => (200, tmdb_show(&[1])),
            _ => (
                200,
                tmdb_episodes(&[(1, Some("2020-01-01")), (2, Some("2020-01-08"))]),
            ),
        });
        state
            .db
            .get()
            .unwrap()
            .execute_batch(
                "CREATE TRIGGER no_gaps BEFORE INSERT ON library_gaps \
                 BEGIN SELECT RAISE(ABORT, 'refused'); END",
            )
            .unwrap();

        assert!(scan(&state, &Progress::default().record(), &never_cancelled()).is_err());
    }

    #[test]
    fn a_cancelled_scan_stops_where_it_was() {
        let state = test_state_with_tmdb("test-key");
        let (show, _) = seed_show_episode(&state, "shw-1", "ep-1");
        link_to_tmdb(&state, &show, 1396);
        let _tmdb = FakeTmdb::start(|_| (200, tmdb_show(&[1])));

        let summary = scan(&state, &Progress::default().record(), &|| true).unwrap();
        assert_eq!(
            summary.shows, 0,
            "cancellation is checked before the TMDB call"
        );
    }
}
