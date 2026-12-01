//! Acquisition by title rather than by request: an interactive search and its
//! grab for any title, and the titles whose files their profile would still
//! upgrade.

use kroma::db;
use kroma::domain::RequestKind;
use kroma::host::HostStorage;
use kroma::prelude::*;
use kroma::Host;

use crate::dtos::InteractiveSearchView;
use crate::http::{bad, require_any, run, READERS};
use crate::rules::files::{held_units, judge_title_files, unit_below_target};
use crate::search::{SearchScope, Subject};
use crate::wire::{Kind, Queued};

pub fn routes() -> Routes {
    let title = Router::new()
        .route("/acquisition/titles/{kind}/{tmdb_id}/search", post(search))
        .route("/acquisition/titles/{kind}/{tmdb_id}/grab", post(grab));
    routes![cutoff].merge(title)
}

fn subject_of(kind: &str, tmdb_id: u64) -> Result<Subject> {
    let kind = RequestKind::parse(kind).ok_or_else(|| bad("unknown kind"))?;
    Ok(Subject::Title { kind, tmdb_id })
}

#[derive(Deserialize)]
struct SearchBody {
    #[serde(default)]
    scope: SearchScope,
}

/// `POST /acquisition/titles/:kind/:tmdbId/search`: every indexer, judged by
/// the title's profile and against what it holds.
async fn search(
    ctx: Ctx,
    user: User,
    Path((kind, tmdb_id)): Path<(String, u64)>,
    Json(body): Json<SearchBody>,
) -> Result<Json<InteractiveSearchView>> {
    require_any(&user, READERS)?;
    let subject = subject_of(&kind, tmdb_id)?;
    let host = Host::from(ctx);
    let view = run(move || crate::search::interactive_search(&host, &subject, body.scope)).await?;
    Ok(Json(view))
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct GrabBody {
    #[serde(default)]
    scope: SearchScope,
    guid: String,
    indexer_id: String,
}

/// `POST /acquisition/titles/:kind/:tmdbId/grab`: one release of the last
/// search of this title.
async fn grab(
    ctx: Ctx,
    user: User,
    Path((kind, tmdb_id)): Path<(String, u64)>,
    Json(body): Json<GrabBody>,
) -> Result<Json<Queued>> {
    require_any(&user, READERS)?;
    let subject = subject_of(&kind, tmdb_id)?;
    let host = Host::from(ctx);
    let grabbing = host.clone();
    let row = run(move || {
        crate::search::grab_cached(&grabbing, &subject, body.scope, &body.guid, &body.indexer_id)
    })
    .await?;
    let id = row.id.clone();
    crate::peers::downloads::activate_later(host, row.id);
    Ok(Json(Queued { id }))
}

/// One monitored title its profile would still upgrade.
#[derive(Debug, Serialize, kroma::Wire)]
#[serde(rename_all = "camelCase")]
pub struct CutoffEntry {
    pub kind: Kind,
    pub tmdb_id: u64,
    pub title: String,
    pub year: Option<u32>,
    pub poster_url: Option<String>,
    pub profile_name: String,
    pub units: usize,
    pub below: usize,
    pub best_quality: Option<String>,
}

/// `GET /acquisition/cutoff`: monitored titles with a file below its profile.
#[kroma::get("/acquisition/cutoff")]
async fn cutoff(ctx: Ctx, user: User) -> Result<Vec<CutoffEntry>> {
    require_any(&user, READERS)?;
    let host = Host::from(ctx);
    run(move || cutoff_list(&host)).await
}

pub fn cutoff_list<S: HostStorage>(state: &S) -> anyhow::Result<Vec<CutoffEntry>> {
    let book = crate::rules::load(state)?;
    let conn = state.db().get()?;
    let titles = db::list_monitored(&conn)?;
    drop(conn);
    let mut out = Vec::new();
    for title in titles {
        let profile = book.profile_for(state, title.kind, title.tmdb_id)?;
        let original = crate::rules::original_language(state, title.kind, title.tmdb_id)?;
        let files = judge_title_files(
            state,
            title.kind,
            title.tmdb_id,
            &book.rules(profile),
            original.as_ref(),
        )?;
        if files.is_empty() {
            continue;
        }
        let units = held_units(&files);
        let below = units
            .iter()
            .filter(|&&(season, episode)| unit_below_target(&files, season, episode, profile))
            .count();
        if below == 0 {
            continue;
        }
        out.push(CutoffEntry {
            kind: Kind(title.kind),
            tmdb_id: title.tmdb_id,
            title: title.title,
            year: title.year,
            poster_url: title.poster_url,
            profile_name: profile.name.clone(),
            units: units.len(),
            below,
            best_quality: files
                .iter()
                .max_by_key(|f| (f.evaluation.quality_rank, f.evaluation.format_score))
                .map(|f| f.evaluation.quality.id().to_string()),
        });
    }
    Ok(out)
}

#[cfg(test)]
mod tests;
