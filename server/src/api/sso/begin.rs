use std::net::SocketAddr;

use axum::extract::{ConnectInfo, State};
use axum::http::{HeaderMap, StatusCode};
use axum::response::{IntoResponse, Response};
use axum::Json;
use serde::Deserialize;
use serde_json::json;

use super::{accepted_origin, now, request_origin, sign_in_config, CALLBACK_PATH};
use crate::api::dto::FlowStarted;
use crate::api::error::lerr;
use crate::api::accounts::AuthMember;
use crate::api::util::{blocking, client_ip};
use crate::i18n::{self, ReqLocale};
use crate::services::settings::Provider;
use crate::services::sso::discovery::{DiscoveryError, Metadata};
use crate::services::sso::flows::{Intent, NewFlow, ReturnTo, Started, FLOW_TTL_SECS};
use crate::services::sso::identify::authorize_url;
use crate::state::SharedState;

/// What a client says about itself when it starts a flow. A browser says
/// nothing: its `Origin` header is where the flow begins and ends. A native
/// app has no origin, so it names the server address it is talking to and
/// asks to be sent back on its own scheme.
#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FlowClient {
    #[serde(default)]
    pub return_to: Option<String>,
    #[serde(default)]
    pub origin: Option<String>,
}

impl FlowClient {
    fn return_to(&self) -> ReturnTo {
        match self.return_to.as_deref() {
            Some("app") => ReturnTo::App,
            _ => ReturnTo::Web,
        }
    }
}

#[derive(Debug, Deserialize)]
pub struct StartBody {
    pub provider: String,
    #[serde(default)]
    pub invite: Option<String>,
    #[serde(flatten)]
    pub client: FlowClient,
}

/// `POST /api/auth/sso/start` `{ provider, invite?, returnTo?, origin? }` →
/// `{ flowId, secret, authorizeUrl, expiresInSec }`. Public: this is how a
/// sign-in begins.
pub async fn start(
    State(state): State<SharedState>,
    ReqLocale(loc): ReqLocale,
    ConnectInfo(addr): ConnectInfo<SocketAddr>,
    headers: HeaderMap,
    Json(body): Json<StartBody>,
) -> Response {
    let invite = body.invite.filter(|token| !token.trim().is_empty());
    let intent = Intent::SignIn { invite };
    let starter = Starter {
        loc,
        headers: &headers,
        addr: &addr,
        client: &body.client,
    };
    begin(&state, starter, (&body.provider, intent)).await
}

#[derive(Debug, Deserialize)]
pub struct LinkBody {
    pub provider: String,
    #[serde(flatten)]
    pub client: FlowClient,
}

/// `POST /api/auth/me/identities` (Bearer) `{ provider }` → a flow that ends
/// with the identity on the caller's account.
pub async fn link(
    State(state): State<SharedState>,
    ReqLocale(loc): ReqLocale,
    ConnectInfo(addr): ConnectInfo<SocketAddr>,
    AuthMember(user): AuthMember,
    headers: HeaderMap,
    Json(body): Json<LinkBody>,
) -> Response {
    let intent = Intent::Link { user_id: user.id };
    let starter = Starter {
        loc,
        headers: &headers,
        addr: &addr,
        client: &body.client,
    };
    begin(&state, starter, (&body.provider, intent)).await
}

/// Who starts a flow: the request they made, and what their client says of itself.
pub(crate) struct Starter<'a> {
    pub loc: &'a str,
    pub headers: &'a HeaderMap,
    pub addr: &'a SocketAddr,
    pub client: &'a FlowClient,
}

/// Opens a flow for `intent` at `provider_id`. A test may run against a
/// provider that is not live yet, and reads it afresh; anything else needs a
/// live one.
pub(crate) async fn begin(
    state: &SharedState,
    starter: Starter<'_>,
    (provider_id, intent): (&str, Intent),
) -> Response {
    match begun(state, starter, (provider_id, intent)).await {
        Ok(flow) => Json(flow).into_response(),
        Err(refused) => refused,
    }
}

async fn begun(
    state: &SharedState,
    starter: Starter<'_>,
    (provider_id, intent): (&str, Intent),
) -> Result<FlowStarted, Response> {
    let origin = starter.origin(state)?;
    let provider = provider_for(state, provider_id, &intent)
        .ok_or_else(|| starter.refused(StatusCode::NOT_FOUND, "sso.providerUnknown"))?;
    let metadata = read_provider(state, &provider, &intent)
        .await?
        .map_err(|error| starter.unreachable(&provider, &error))?;
    let redirect_uri = format!("{origin}{CALLBACK_PATH}");
    let new = NewFlow {
        provider_id: provider.id.clone(),
        fingerprint: provider.fingerprint(),
        intent,
        origin,
        return_to: starter.client.return_to(),
        redirect_uri: redirect_uri.clone(),
    };
    let started = starter.open(state, new)?;
    Ok(FlowStarted {
        authorize_url: authorize_url(&metadata, &provider, &started, &redirect_uri),
        flow_id: started.id,
        secret: started.secret,
        expires_in_sec: FLOW_TTL_SECS,
    })
}

impl Starter<'_> {
    fn origin(&self, state: &SharedState) -> Result<String, Response> {
        request_origin(state, self.headers)
            .or_else(|| accepted_origin(state, self.client.origin.as_deref()?))
            .ok_or_else(|| self.refused(StatusCode::BAD_REQUEST, "sso.originInvalid"))
    }

    fn open(&self, state: &SharedState, new: NewFlow) -> Result<Started, Response> {
        let address = client_ip(self.headers, self.addr, &state.config.trusted_proxies);
        let opened = state.sso.flows.start(new, &address, now());
        opened.ok_or_else(|| self.refused(StatusCode::TOO_MANY_REQUESTS, "sso.tooManyFlows"))
    }

    fn refused(&self, status: StatusCode, key: &str) -> Response {
        lerr(self.loc, status, key)
    }

    fn unreachable(&self, provider: &Provider, error: &DiscoveryError) -> Response {
        tracing::warn!(provider = %provider.id, error = ?error, "sign-in provider unreadable");
        (
            StatusCode::BAD_GATEWAY,
            Json(json!({
                "error": i18n::t(self.loc, "sso.providerUnreachable", &[]),
                "code": "sso.providerUnreachable",
                "reason": error.code(),
            })),
        )
            .into_response()
    }
}

fn is_test(intent: &Intent) -> bool {
    matches!(intent, Intent::Test { .. })
}

fn provider_for(state: &SharedState, id: &str, intent: &Intent) -> Option<Provider> {
    let config = sign_in_config(state);
    let provider = config.provider(id)?;
    let usable = provider.is_live() || (is_test(intent) && provider.is_configured());
    usable.then(|| provider.clone())
}

async fn read_provider(
    state: &SharedState,
    provider: &Provider,
    intent: &Intent,
) -> Result<Result<Metadata, DiscoveryError>, Response> {
    let (state, issuer, afresh) = (state.clone(), provider.issuer.clone(), is_test(intent));
    blocking(move || {
        let read = if afresh {
            state.sso.directory.read(&issuer, now())
        } else {
            state.sso.directory.lookup(&issuer, now())
        };
        Ok(read.map(|(metadata, _)| metadata))
    })
    .await
}
