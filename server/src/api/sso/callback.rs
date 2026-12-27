use axum::extract::{Query, State};
use axum::response::{IntoResponse, Redirect, Response};
use serde::Deserialize;

use super::{sign_in_config, APP_RETURN, WEB_RETURN};
use crate::api::util::{blocking, query, tell};
use crate::db;
use crate::model::{Audience, NotificationEvent, NotificationSpec, Permission};
use crate::services::jobs::now_secs;
use crate::services::settings::{self, Provider};
use crate::services::sso::admit::{admit, Identity, Outcome, Waiting};
use crate::services::sso::flows::{Flow, Intent, ReturnTo};
use crate::services::sso::identify::{identify, provider_said, IdentifyError};
use crate::services::sso::person::Person;
use crate::state::SharedState;

const SERVER_FAILED: &str = "server.failed";

#[derive(Debug, Deserialize)]
pub struct CallbackQuery {
    pub state: Option<String>,
    pub code: Option<String>,
    pub error: Option<String>,
}

/// `GET /api/auth/sso/callback?state&code` → 303 back to the client that began
/// the flow. This is the address a provider redirects the person's browser to.
/// Whatever happened is parked under the flow; the redirect carries only the
/// code that, with the starter's secret, collects it. A browser that opens the
/// address twice, or hangs up on the first try, is sent to the same place.
pub async fn callback(
    State(state): State<SharedState>,
    Query(q): Query<CallbackQuery>,
) -> Response {
    let answer = q.error.as_deref().or(q.code.as_deref()).unwrap_or_default();
    let arrival = q
        .state
        .as_deref()
        .and_then(|sent| state.sso.flows.arrive(sent, answer, now_secs()));
    let Some(arrival) = arrival else {
        return lapsed();
    };

    let back = match arrival.flow.return_to {
        ReturnTo::Web => format!("{}{WEB_RETURN}", arrival.flow.origin),
        ReturnTo::App => APP_RETURN.to_string(),
    };
    let flow_id = arrival.flow.id.clone();
    if arrival.is_first {
        tokio::spawn(conclude(state, arrival.flow.clone(), q));
    }
    match arrival.landed().await {
        Some(code) => Redirect::to(&format!("{back}?flow={flow_id}&code={code}")).into_response(),
        None => lapsed(),
    }
}

fn lapsed() -> Response {
    Redirect::to(WEB_RETURN).into_response()
}

async fn conclude(state: SharedState, flow: Flow, q: CallbackQuery) {
    let outcome = match (q.error, q.code) {
        (Some(error), _) => Outcome::Failed(provider_said(&error)),
        (None, None) => Outcome::Failed(provider_said("no_code")),
        (None, Some(code)) => settle(&state, &flow, code)
            .await
            .unwrap_or_else(|_| Outcome::Failed(SERVER_FAILED.to_string())),
    };
    state.sso.flows.settle(&flow.id, outcome);
}

async fn settle(state: &SharedState, flow: &Flow, code: String) -> Result<Outcome, Response> {
    let Some(provider) = provider_of(state, flow) else {
        return Ok(Outcome::Failed(provider_said("changed")));
    };
    let asked = (&provider, flow);
    let identity = match identified(state, asked, code).await? {
        Ok(identity) => identity,
        Err(e) => {
            tracing::warn!(provider = %provider.id, error = ?e, "provider sign-in failed");
            return Ok(Outcome::Failed(e.code()));
        }
    };
    let outcome = decided(state, asked, identity).await?;
    follow_up(state, asked, &outcome).await;
    Ok(outcome)
}

fn provider_of(state: &SharedState, flow: &Flow) -> Option<Provider> {
    let is_a_test = matches!(flow.intent, Intent::Test { .. });
    sign_in_config(state)
        .provider(&flow.provider_id)
        .filter(|p| p.fingerprint() == flow.fingerprint && (is_a_test || p.is_live()))
        .cloned()
}

async fn identified(
    state: &SharedState,
    (provider, flow): (&Provider, &Flow),
    code: String,
) -> Result<Result<Identity, IdentifyError>, Response> {
    let (caller, asked, flown) = (state.clone(), provider.clone(), flow.clone());
    blocking(move || {
        Ok(identify(
            &caller.sso.directory,
            &asked,
            &flown,
            &code,
            now_secs(),
        ))
    })
    .await
}

async fn decided(
    state: &SharedState,
    (provider, flow): (&Provider, &Flow),
    identity: Identity,
) -> Result<Outcome, Response> {
    let (decided_by, intent) = (provider.clone(), flow.intent.clone());
    query(&state.db, move |pool| {
        let outcome = admit(&pool, &decided_by, identity, &intent, now_secs())?;
        if let Outcome::SignedIn {
            user_id,
            created: true,
        } = &outcome
        {
            db::set_whats_new_seen(&pool, user_id, crate::VERSION)?;
        }
        Ok(outcome)
    })
    .await
}

async fn follow_up(state: &SharedState, (provider, flow): (&Provider, &Flow), outcome: &Outcome) {
    match outcome {
        Outcome::Tested(_) => settings::mark_provider_tested(
            &state.settings,
            &state.db,
            &provider.id,
            &flow.fingerprint,
        ),
        Outcome::Waiting(Waiting::Requested { filed: true }, identity) => {
            tell_the_admins(state, provider, &identity.person).await;
        }
        _ => {}
    }
}

async fn tell_the_admins(state: &SharedState, provider: &Provider, person: &Person) {
    let spec = NotificationSpec::new(
        NotificationEvent::SystemJoinRequested,
        "notifications.system.join.requested.title",
        "notifications.system.join.requested.body",
    )
    .param(
        "user",
        person.name.clone().unwrap_or_else(|| person.label()),
    )
    .param("provider", provider.label.clone())
    .link("/admin/users");
    tell(state, Audience::permission(Permission::UsersManage), spec).await;
}
