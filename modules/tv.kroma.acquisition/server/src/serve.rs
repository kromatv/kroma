//! The `acquisition` point: what this module answers behind the core's
//! `/api/requests/:id/search` and `/grab`, and the core's search-now.

use kroma::domain::RequestKind;
use kroma::points::acquisition::{provide, Provider};
use kroma::points::{
    GrabAsk, NotStarted as Refusal, SearchAsk, SearchNow, SearchNowAsk, SearchScope as Scope,
    SearchUnit,
};
use kroma::{blocking, Ctx, Host, Result, Router};

use crate::on_demand::{NotStarted, Started, Unit};
use crate::search::{SearchScope, Subject};

struct Acquisition;

impl Provider for Acquisition {
    async fn search(&self, ctx: Ctx, ask: SearchAsk) -> Result<serde_json::Value> {
        let host = Host::from(ctx);
        blocking(move || {
            let subject = Subject::request(&ask.request_id);
            let view = crate::search::interactive_search(&host, &subject, scope(ask.scope))?;
            Ok(serde_json::to_value(view)?)
        })
        .await
    }

    async fn search_now(&self, ctx: Ctx, ask: SearchNowAsk) -> Result<SearchNow> {
        let host = Host::from(ctx);
        blocking(move || {
            let kind = RequestKind::parse(&ask.kind)
                .ok_or_else(|| anyhow::anyhow!("unknown kind {}", ask.kind))?;
            let units: Vec<Unit> = ask.units.iter().map(unit).collect();
            let started = crate::on_demand::start_title_search(&host, kind, ask.tmdb_id, &units)?;
            Ok(answer(started))
        })
        .await
    }

    async fn grab(&self, ctx: Ctx, ask: GrabAsk) -> Result<String> {
        let host = Host::from(ctx);
        let grabbing = host.clone();
        let row = blocking(move || {
            let subject = Subject::request(&ask.request_id);
            let scope = scope(ask.scope);
            let row = crate::search::grab_cached(&grabbing, &subject, scope, &ask.guid, &ask.indexer_id)?;
            Ok(row)
        })
        .await?;
        let id = row.id.clone();
        crate::peers::downloads::activate_later(host, row.id);
        Ok(id)
    }
}

/// The routes answering the `acquisition` point.
pub fn points() -> Router {
    provide(Acquisition)
}

fn scope(scope: Scope) -> SearchScope {
    match scope {
        Scope::All => SearchScope::All,
        Scope::Movie => SearchScope::Movie,
        Scope::Season { season } => SearchScope::Season { season },
        Scope::Episode { season, episode } => SearchScope::Episode { season, episode },
    }
}

fn unit(unit: &SearchUnit) -> Unit {
    Unit {
        season: unit.season,
        episode: unit.episode,
    }
}

fn answer(started: Started) -> SearchNow {
    let reason = match started.reason {
        Some(NotStarted::Busy) => Some(Refusal::Busy),
        Some(NotStarted::NoIndexer) => Some(Refusal::NoIndexer),
        Some(NotStarted::VpnClosed) => Some(Refusal::VpnClosed),
        None => None,
    };
    SearchNow {
        started: started.started,
        reason,
        units: started.units.and_then(|units| u32::try_from(units).ok()),
    }
}

#[cfg(test)]
mod tests;
