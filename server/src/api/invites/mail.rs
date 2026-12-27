//! An invitation sent to a mailbox by the server, the way a credential reset is.

use axum::extract::{FromRequestParts, Path, State};
use axum::http::request::Parts;
use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use axum::Json;
use serde::Deserialize;
use serde_json::json;

use crate::api::admin::{relay_url, web_base};
use crate::api::error::{json_error, lerr};
use crate::api::permission::UsersManager;
use crate::api::util::query;
use crate::db;
use crate::i18n;
use crate::model::User;
use crate::services::email::{self, Delivery, EmailKind, OutboundEmail, RelayTarget};
use crate::services::jobs::now_secs;
use crate::state::SharedState;

const MAX_ADDRESS_CHARS: usize = 254;
const ADDRESS_INVALID: &str = "admin.invitationMailAddressInvalid";
const APP_LINK: &str = "https://open.kroma.tv/#";

pub(super) struct InviteManager {
    user: User,
    token: String,
}

impl FromRequestParts<SharedState> for InviteManager {
    type Rejection = Response;

    async fn from_request_parts(
        parts: &mut Parts,
        state: &SharedState,
    ) -> Result<Self, Self::Rejection> {
        let UsersManager(user) = UsersManager::from_request_parts(parts, state).await?;
        let Path(token) = Path::<String>::from_request_parts(parts, state)
            .await
            .map_err(IntoResponse::into_response)?;
        Ok(Self { user, token })
    }
}

#[derive(Debug, Deserialize)]
pub struct MailInviteBody {
    pub to: String,
    pub locale: Option<String>,
}

fn recipient(raw: &str) -> Option<String> {
    let address = raw.trim().to_lowercase();
    let plausible = address.contains('@')
        && address.chars().count() <= MAX_ADDRESS_CHARS
        && !address.chars().any(|c| c.is_whitespace() || c.is_control());
    plausible.then_some(address)
}

fn in_the_app(page: &str) -> String {
    format!("{APP_LINK}{}", page.trim_start_matches("https://"))
}

async fn live_invite(state: &SharedState, loc: &str, token: &str) -> Result<(), Response> {
    let token = token.to_string();
    let invite = query(&state.db, move |pool| db::get_invite(&pool, &token)).await?;
    match invite {
        None => Err(lerr(loc, StatusCode::NOT_FOUND, "admin.invitationGone")),
        Some(invite) if invite.open_at(now_secs()) => Ok(()),
        Some(_) => Err(lerr(loc, StatusCode::CONFLICT, "admin.invitationSpent")),
    }
}

fn written_in(body: &MailInviteBody, user: &User) -> &'static str {
    body.locale
        .as_deref()
        .and_then(i18n::normalize)
        .unwrap_or_else(|| i18n::user_locale(user))
}

fn delivered(delivery: Delivery) -> Response {
    Json(json!({ "delivered": delivery })).into_response()
}

/// `POST /api/invites/:token/mail` `{ to, locale? }` (Bearer + `users.manage`)
/// → `{ delivered }`, as a reset answers. The message is written in `locale`,
/// else in the caller's language, and its one link opens the KROMA app on this
/// server's public address, the only origin the relay lets it lead to. `manual`
/// when the server sends no mail or knows no public address. `400` for an
/// address that is not one, `404` for an unknown invitation, `409` for one
/// spent or expired, `502` when the mail could not leave. The invitation never
/// changes.
pub(super) async fn mail_invite(
    State(state): State<SharedState>,
    call: InviteManager,
    Json(body): Json<MailInviteBody>,
) -> Result<Response, Response> {
    let loc = i18n::user_locale(&call.user);
    let to =
        recipient(&body.to).ok_or_else(|| lerr(loc, StatusCode::BAD_REQUEST, ADDRESS_INVALID))?;
    live_invite(&state, loc, &call.token).await?;
    let Some(origin) = web_base(&state) else {
        return Ok(delivered(Delivery::Manual));
    };
    let message = OutboundEmail {
        to,
        locale: written_in(&body, &call.user),
        url: in_the_app(&format!("{origin}/join?invite={}", call.token)),
        server_name: state.settings.get_str("serverName"),
        kind: EmailKind::Invite,
    };
    send(&state, &origin, &message)
        .await
        .map(delivered)
        .map_err(|why| not_sent(loc, &why))
}

async fn send(
    state: &SharedState,
    origin: &str,
    message: &OutboundEmail,
) -> Result<Delivery, String> {
    let target = RelayTarget {
        url: relay_url(state),
        origin,
    };
    email::send(&state.settings, &state.db, Some(&target), message).await
}

fn not_sent(loc: &str, why: &str) -> Response {
    let prefix = i18n::t(loc, "admin.invitationMailFailed", &[]);
    json_error(StatusCode::BAD_GATEWAY, &format!("{prefix}: {why}"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_link_for_the_app_names_the_scheme_only_when_it_is_not_https() {
        let secure = in_the_app("https://kroma.test/join?invite=t1");
        let plain = in_the_app("http://192.168.1.5:4040/join?invite=t1");

        assert_eq!(secure, "https://open.kroma.tv/#kroma.test/join?invite=t1");
        assert_eq!(
            plain,
            "https://open.kroma.tv/#http://192.168.1.5:4040/join?invite=t1"
        );
    }

    #[test]
    fn an_address_is_one_word_of_at_most_254_letters() {
        let of_length = |length: usize| format!("ana@{}", "a".repeat(length - 4));

        assert!(recipient(&of_length(254)).is_some());
        assert_eq!(recipient(&of_length(255)), None);
        assert_eq!(
            recipient(" Ana@Test.dev "),
            Some("ana@test.dev".to_string())
        );
        assert_eq!(recipient("ana test@test.dev"), None);
        assert_eq!(recipient("ana"), None);
    }
}
