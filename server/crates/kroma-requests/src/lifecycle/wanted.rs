use anyhow::{bail, Result};

use kroma_module_host::HostStorage;
use kroma_primitives::now_ms;

use crate::db;
use crate::held;
use crate::model::{MediaRequest, RequestCoverage, RequestKind};
use crate::tmdb::discover::DiscoverRawDetail;

use crate::monitoring::{fetch_detail, roster, SwitchedOff, Units};
use crate::title_rows::TitleRows;

/// Puts an approved request's rows in the ledger and monitors its title.
pub(super) fn materialize_wanted<S: HostStorage>(state: &S, id: &str) -> Result<()> {
    let req = held::request(state, id)?;
    let detail = fetch_detail(state, req.kind, req.tmdb_id)?;
    let rows = build_wanted_rows_from(state, &req, &detail)?;
    db::claim_wanted(state.db(), &req.id, &rows, now_ms())?;
    crate::monitoring::monitor_for_request(state, &req, &detail)
}

/// [`materialize_wanted`] for an approved request that was just asked for more:
/// an episode switched off since it arrived stays off unless `asked` names it.
pub(super) fn widen_wanted<S: HostStorage>(
    state: &S,
    id: &str,
    asked: RequestCoverage,
) -> Result<()> {
    let req = held::request(state, id)?;
    let detail = fetch_detail(state, req.kind, req.tmdb_id)?;
    let off = SwitchedOff::of(state, &req)?;
    let ask = MediaRequest {
        seasons: asked.seasons,
        episodes: asked.episodes,
        ..req.clone()
    };
    let named = Units::asked_by(&ask, &detail);
    let mut rows = build_wanted_rows_from(state, &req, &detail)?;
    rows.retain(|row| named.hold_row(row) || !off.holds(row));
    db::claim_wanted(state.db(), &req.id, &rows, now_ms())?;
    crate::monitoring::monitor_for_request(state, &req, &detail)
}

/// The wanted rows a request WOULD get on approval, persisting nothing.
pub fn preview_wanted<S: HostStorage>(state: &S, req: &MediaRequest) -> Result<Vec<db::WantedRow>> {
    let detail = fetch_detail(state, req.kind, req.tmdb_id)?;
    build_wanted_rows_from(state, req, &detail)
}

pub(super) fn build_wanted_rows_from<S: HostStorage>(
    state: &S,
    req: &MediaRequest,
    detail: &DiscoverRawDetail,
) -> Result<Vec<db::WantedRow>> {
    let rows = TitleRows {
        request_id: Some(&req.id),
        tmdb_id: req.tmdb_id,
        imdb_id: detail.imdb_id.as_deref(),
        title: &req.title,
        year: req.year,
    };
    if req.kind == RequestKind::Movie {
        return Ok(vec![rows.movie(detail.available_date.clone())]);
    }
    let asked = Units::asked_by(req, detail);
    let listed = roster(state, req.tmdb_id, asked.seasons_touched())?;
    let wanted = rows.episodes(&listed, &asked);
    if wanted.is_empty() {
        bail!("TMDB lists no episodes for the requested seasons");
    }
    Ok(wanted)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::lifecycle::test_fixtures::{movie_detail, raw_detail, req};
    use crate::lifecycle::test_support::{insert_req, test_host};
    use crate::model::RequestStatus;
    use crate::testing::FakeTmdb;

    #[test]
    fn build_wanted_rows_from_movie_makes_one_row_with_release_gate() {
        let host = test_host();
        let request = req(RequestKind::Movie, RequestStatus::Approved);
        let detail = raw_detail(Some("tt0133093"), Some("2020-01-01"));
        let rows = build_wanted_rows_from(&host, &request, &detail).unwrap();
        assert_eq!(rows.len(), 1);
        assert_eq!(rows[0].kind, "movie");
        assert_eq!(rows[0].tmdb_id, request.tmdb_id);
        assert_eq!(rows[0].imdb_id.as_deref(), Some("tt0133093"));
        assert_eq!(rows[0].air_date.as_deref(), Some("2020-01-01"));
        assert_eq!(rows[0].status, "wanted");
    }

    #[test]
    fn build_wanted_rows_from_show_with_empty_seasons_bails() {
        let host = test_host();
        let mut request = req(RequestKind::Show, RequestStatus::Approved);
        request.seasons = Some(Vec::new());
        let detail = raw_detail(None, None);
        assert!(build_wanted_rows_from(&host, &request, &detail).is_err());
    }

    #[test]
    fn a_preview_reports_the_rows_an_approval_would_write_without_writing_them() {
        let host = test_host();
        let _tmdb = FakeTmdb::start(|_| (200, movie_detail("The Matrix", "1999-03-31")));
        insert_req(
            &host,
            "r-1",
            RequestKind::Movie,
            603,
            RequestStatus::Pending,
        );
        let conn = host.db().get().unwrap();
        let req = db::get_request(&conn, "r-1").unwrap().unwrap();
        drop(conn);

        let out = preview_wanted(&host, &req).unwrap();

        assert_eq!(out.len(), 1);
        assert_eq!(out[0].kind, "movie");
        assert_eq!(out[0].imdb_id.as_deref(), Some("tt0000001"));
        let conn = host.db().get().unwrap();
        assert!(db::wanted_for_request(&conn, "r-1").unwrap().is_empty());
    }
}
