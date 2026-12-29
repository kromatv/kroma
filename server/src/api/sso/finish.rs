use axum::extract::State;
use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use axum::Json;
use serde::Deserialize;

use crate::api::accounts::{auth_result, ThisDevice};
use crate::api::dto::{FlowResult, TestReportView};
use crate::api::error::lerr;
use crate::api::util::query;
use crate::db;
use crate::i18n::ReqLocale;
use crate::services::jobs::now_secs;
use crate::services::sso::admit::{self, Identity, Outcome, Refusal, TestReport, Waiting};
use crate::services::sso::flows::Collected;
use crate::state::SharedState;

/// The two halves of a flow: the secret its start returned, and the code its
/// redirect carried.
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FlowKeys {
    pub flow_id: String,
    pub secret: String,
    #[serde(default)]
    pub code: String,
}

fn refusal_word(refusal: Refusal) -> &'static str {
    match refusal {
        Refusal::Group => "group",
        Refusal::Blocked => "blocked",
        Refusal::Full => "full",
        Refusal::NoEmail => "noEmail",
        Refusal::InviteInvalid => "inviteInvalid",
        Refusal::LinkedElsewhere => "linkedElsewhere",
    }
}

fn report_view(report: TestReport) -> TestReportView {
    TestReportView {
        subject: report.person.subject,
        username: report.person.username,
        email: report.person.email,
        name: report.person.name,
        groups: report.person.groups,
        admitted: report.admitted,
    }
}

fn refused(refusal: Refusal) -> FlowResult {
    FlowResult::Refused {
        reason: refusal_word(refusal),
    }
}

fn lapsed(loc: &'static str) -> Response {
    lerr(loc, StatusCode::NOT_FOUND, "sso.flowExpired")
}

/// `POST /api/auth/sso/finish` `{ flowId, secret, code }` → `{ status, … }`.
/// A sign-in answers with the shape a password sign-in returns, under
/// `status: "signedIn"` and with `isNew`, and a link is written here, for whoever holds both
/// halves. `404` for a flow that is unknown, lapsed or already collected, and
/// for either half being wrong: the four read alike.
pub async fn finish(
    State(state): State<SharedState>,
    ReqLocale(loc): ReqLocale,
    ThisDevice(device): ThisDevice,
    Json(keys): Json<FlowKeys>,
) -> Result<Response, Response> {
    let collected = state
        .sso
        .flows
        .collect(&keys.flow_id, &keys.secret, &keys.code, now_secs());
    let result = match collected {
        Collected::Unknown => return Err(lapsed(loc)),
        Collected::Pending => FlowResult::Pending,
        Collected::Done(done) => result_of(&state, (loc, device), done.1).await?,
    };
    Ok(Json(result).into_response())
}

async fn result_of(
    state: &SharedState,
    caller: (&'static str, db::DeviceHints),
    outcome: Outcome,
) -> Result<FlowResult, Response> {
    match outcome {
        Outcome::SignedIn { user_id, .. } => signed_in(state, caller, user_id).await,
        Outcome::Linking { user_id, identity } => linked(state, user_id, identity).await,
        Outcome::Waiting(waiting, _) => Ok(waiting_result(&waiting)),
        Outcome::Refused(refusal) => Ok(refused(refusal)),
        Outcome::Failed(reason) => Ok(FlowResult::Failed { reason }),
        Outcome::Tested(report) => Ok(FlowResult::Tested {
            report: report_view(report),
        }),
    }
}

async fn signed_in(
    state: &SharedState,
    (loc, device): (&'static str, db::DeviceHints),
    user_id: String,
) -> Result<FlowResult, Response> {
    let (user, is_new) = query(&state.db, move |pool| {
        Ok((db::user_by_id(&pool, &user_id)?, db::never_came_in(&pool, &user_id)?))
    })
    .await?;
    let user = user.ok_or_else(|| lapsed(loc))?;
    let session = auth_result(state, user, device).await?;
    Ok(FlowResult::SignedIn { session: Box::new(session), is_new })
}

async fn linked(
    state: &SharedState,
    user_id: String,
    identity: Identity,
) -> Result<FlowResult, Response> {
    let is_linked = query(&state.db, move |pool| {
        admit::link(&pool, &user_id, &identity)
    })
    .await?;
    if is_linked {
        return Ok(FlowResult::Linked);
    }
    Ok(refused(Refusal::LinkedElsewhere))
}

fn waiting_result(waiting: &Waiting) -> FlowResult {
    match waiting {
        Waiting::Requested { .. } => FlowResult::Requested,
        Waiting::EmailTaken => FlowResult::EmailTaken,
        Waiting::InvitationOnly => FlowResult::InvitationOnly,
    }
}
