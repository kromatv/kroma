//! The two buttons behind an on-demand search.

use kroma::domain::RequestKind;
use kroma::prelude::*;
use kroma::Host;

use super::{Unit, start_cutoff_search, start_title_search};
use crate::http::{bad, require_any, run, READERS};

const MAX_UNITS: usize = 500;

pub fn routes() -> Routes {
    let title = Router::new().route(
        "/acquisition/titles/{kind}/{tmdb_id}/search-now",
        post(title_now),
    );
    routes![cutoff_now].merge(title)
}

fn kind_of(raw: &str) -> Result<RequestKind> {
    RequestKind::parse(raw).ok_or_else(|| bad("unknown kind"))
}

#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
struct UnitsBody {
    #[serde(default)]
    units: Vec<Unit>,
}

/// `POST /acquisition/titles/:kind/:tmdbId/search-now`: search every missing
/// unit of the title, or the ones `units` names, without reading the backoff.
async fn title_now(
    ctx: Ctx,
    user: User,
    Path((kind, tmdb_id)): Path<(String, u64)>,
    Json(body): Json<UnitsBody>,
) -> Result<Json<super::Started>> {
    require_any(&user, READERS)?;
    let kind = kind_of(&kind)?;
    if body.units.len() > MAX_UNITS {
        return Err(bad("too many units in one search"));
    }
    let host = Host::from(ctx);
    let answer = run(move || start_title_search(&host, kind, tmdb_id, &body.units)).await?;
    Ok(Json(answer))
}

/// `POST /acquisition/cutoff/search-now`: search every monitored title a
/// better copy could still improve, without reading their upgrade waits.
#[kroma::post("/acquisition/cutoff/search-now")]
async fn cutoff_now(ctx: Ctx, user: User) -> Result<super::Started> {
    require_any(&user, READERS)?;
    let host = Host::from(ctx);
    run(move || start_cutoff_search(&host)).await
}

#[cfg(test)]
mod tests;
