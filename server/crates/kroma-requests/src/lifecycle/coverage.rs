use anyhow::{bail, Result};

use kroma_module_host::HostStorage;
use kroma_primitives::now_ms;

use crate::db;
use crate::held;
use crate::model::{MediaRequest, RequestCoverage, RequestKind, RequestStatus};

use super::availability::match_one;
use super::notify::publish;
use super::wanted::preview_wanted;

/// Set exactly what a show request covers: the whole show (`None`/`None`), some
/// seasons, some episodes, or a mix. Unlike the merge a second ask performs,
/// this can NARROW as well as widen -- it is the admin saying what is wanted,
/// not another viewer adding to it.
///
/// The ledger is reconciled rather than rebuilt, so an episode that stays in
/// scope keeps whatever state it had: rebuilding it would forget that a download
/// is queued or that the file is already on disk. What comes out of it is what
/// the automatic search pass works from, so this is also how an admin says what
/// the job should be hunting.
pub fn set_coverage<S: HostStorage>(
    state: &S,
    id: &str,
    covers: RequestCoverage,
) -> Result<MediaRequest> {
    let status = scopable(state, id)?.status;
    db::set_request_coverage(state.db(), id, &covers.sorted())?;

    // A pending request has no ledger yet; approving it builds one from the
    // coverage just set, so there is nothing to reconcile until then.
    let status = if status == RequestStatus::Pending {
        status
    } else {
        reconcile_wanted(state, id)?;
        match_one(state, id)?.unwrap_or(status)
    };
    publish(state, id, status);
    state.trigger_job("acquisition.search", "request-coverage");
    held::request(state, id)
}

fn scopable<S: HostStorage>(state: &S, id: &str) -> Result<MediaRequest> {
    let req = held::request(state, id)?;
    if req.kind != RequestKind::Show {
        bail!("a movie request covers one film; there is nothing to scope");
    }
    if req.status == RequestStatus::Denied {
        bail!("request was denied; delete it and ask again");
    }
    Ok(req)
}

/// Bring the ledger in line with what the request now covers, KEEPING the state
/// of every row that survives. `claim_wanted` keeps rows already there and
/// `prune_wanted` drops the ones that fell out of scope; between them nothing
/// that was grabbed or is on disk is forgotten.
fn reconcile_wanted<S: HostStorage>(state: &S, id: &str) -> Result<()> {
    let rows = preview_wanted(state, &held::request(state, id)?)?;
    db::claim_wanted(state.db(), id, &rows, now_ms())?;
    let covered = held::by_unit(&rows);
    let keep: Vec<String> = held::request_rows(state, id)?
        .into_iter()
        .filter(|row| covered.contains_key(&(row.season, row.episode)))
        .map(|row| row.id)
        .collect();
    db::prune_wanted(state.db(), id, &keep)?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::lifecycle::test_support::{host_with_tmdb, insert_req};
    use crate::testing::FakeTmdb;

    fn seasons(listed: &[u32]) -> RequestCoverage {
        RequestCoverage {
            seasons: Some(listed.to_vec()),
            episodes: None,
        }
    }

    #[test]
    fn coverage_is_not_a_thing_a_movie_request_has() {
        let host = host_with_tmdb(Some("k"));
        insert_req(&host, "r1", RequestKind::Movie, 7, RequestStatus::Approved);
        let err = set_coverage(&host, "r1", seasons(&[1])).unwrap_err();
        assert!(err.to_string().contains("nothing to scope"), "{err}");
    }

    #[test]
    fn coverage_refuses_a_denied_request() {
        let host = host_with_tmdb(Some("k"));
        insert_req(&host, "r1", RequestKind::Show, 42, RequestStatus::Denied);
        assert!(set_coverage(&host, "r1", seasons(&[1]))
            .unwrap_err()
            .to_string()
            .contains("denied"));
    }

    #[test]
    fn coverage_on_a_pending_request_only_records_the_target() {
        let host = host_with_tmdb(Some("k"));
        insert_req(&host, "r1", RequestKind::Show, 42, RequestStatus::Pending);
        let req = set_coverage(&host, "r1", seasons(&[3, 1, 1])).unwrap();
        assert_eq!(req.seasons, Some(vec![1, 3]), "sorted and deduped");
        assert_eq!(
            req.status,
            RequestStatus::Pending,
            "recording a target approves nothing"
        );
        let conn = host.db().get().unwrap();
        assert!(db::wanted_for_request(&conn, "r1").unwrap().is_empty());
    }

    #[test]
    fn coverage_normalizes_empty_lists_to_the_whole_show() {
        let host = host_with_tmdb(Some("k"));
        insert_req(&host, "r1", RequestKind::Show, 42, RequestStatus::Pending);
        let nothing = RequestCoverage {
            seasons: Some(Vec::new()),
            episodes: Some(Vec::new()),
        };
        let req = set_coverage(&host, "r1", nothing).unwrap();
        assert_eq!(req.seasons, None);
        assert_eq!(req.episodes, None);
    }

    #[test]
    fn narrowing_coverage_drops_the_rows_that_left_and_keeps_the_rest_as_they_were() {
        let host = host_with_tmdb(Some("k"));
        insert_req(&host, "r1", RequestKind::Show, 42, RequestStatus::Approved);
        let mk = |id: &str, season: u32, episode: u32, status: &str| db::WantedRow {
            id: id.into(),
            request_id: Some("r1".into()),
            kind: "episode".into(),
            tmdb_id: 42,
            title: "T".into(),
            season: Some(season),
            episode: Some(episode),
            air_date: Some("2020-01-01".into()),
            status: status.into(),
            ..db::WantedRow::default()
        };
        db::claim_wanted(
            host.db(),
            "r1",
            &[mk("keep", 1, 1, "available"), mk("drop", 2, 1, "wanted")],
            0,
        )
        .unwrap();

        let rows = {
            let conn = host.db().get().unwrap();
            db::wanted_for_request(&conn, "r1").unwrap()
        };
        assert_eq!(rows.len(), 2, "both there before narrowing");

        db::prune_wanted(host.db(), "r1", &["keep".into()]).unwrap();
        let conn = host.db().get().unwrap();
        let after = db::wanted_for_request(&conn, "r1").unwrap();
        assert_eq!(after.len(), 1);
        assert_eq!(
            after[0].status, "available",
            "the survivor did not forget its file"
        );
    }

    #[test]
    fn narrowing_an_approved_request_rebuilds_its_ledger_from_tmdb() {
        let host = host_with_tmdb(Some("k"));
        let _tmdb = FakeTmdb::start(|path| match path {
            "/tv/42" => (
                200,
                serde_json::json!({ "name": "T", "seasons": [{ "season_number": 1 }, { "season_number": 2 }] }),
            ),
            "/tv/42/season/1" => (
                200,
                serde_json::json!({ "episodes": [{ "episode_number": 1, "air_date": "2020-01-01" }] }),
            ),
            "/tv/42/season/2" => (
                200,
                serde_json::json!({ "episodes": [{ "episode_number": 1, "air_date": "2021-01-01" }] }),
            ),
            _ => (404, serde_json::json!({})),
        });
        insert_req(&host, "r1", RequestKind::Show, 42, RequestStatus::Approved);
        set_coverage(&host, "r1", RequestCoverage::default()).unwrap();

        set_coverage(&host, "r1", seasons(&[1])).unwrap();

        let conn = host.db().get().unwrap();
        let rows = db::wanted_for_request(&conn, "r1").unwrap();
        assert_eq!(rows.len(), 1);
        assert_eq!(rows[0].season, Some(1));
    }
}
