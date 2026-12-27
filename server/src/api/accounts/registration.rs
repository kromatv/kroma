//! The steps of a registration with a password: reading the form, whether an
//! invitation is open, whether the name and the address are free, the owner of
//! an empty server, and the account an invitation makes.

use std::net::SocketAddr;

use axum::http::{HeaderMap, StatusCode};
use axum::response::Response;

use crate::api::error::lerr;
use crate::api::origin::may_claim;
use crate::api::util::{client_ip, query, unseen_proxy};
use crate::db;
use crate::model::User;
use crate::services::auth;
use crate::services::jobs::now_secs;
use crate::state::SharedState;

use super::credentials::{RegisterBody, MIN_PASSWORD_LEN};
use super::waiting::{claim, invited_account, Joining};

pub(super) struct Registrant {
    pub email: String,
    pub username: String,
    pub password: String,
}

pub(super) fn registrant(body: &RegisterBody) -> Option<Registrant> {
    let email = body.email.trim().to_lowercase();
    let username = body.username.trim().to_string();
    let valid =
        email.contains('@') && !username.is_empty() && body.password.len() >= MIN_PASSWORD_LEN;
    valid.then(|| Registrant {
        email,
        username,
        password: body.password.clone(),
    })
}

pub(super) struct Arrival {
    pub who: Registrant,
    pub invite: Option<String>,
    pub is_local: bool,
}

pub(super) async fn open_account(
    state: &SharedState,
    loc: &'static str,
    arrival: Arrival,
) -> Result<User, Response> {
    let is_first = query(&state.db, move |pool| db::user_count(&pool)).await? == 0;
    if !is_first {
        invite_open(state, loc, arrival.invite.clone()).await?;
    }
    let waiting = account_with_free_names(state, loc, &arrival).await?;
    if is_first {
        if let Some(owner) = first_owner(state, loc, &arrival).await? {
            return Ok(owner);
        }
    }
    join(state, loc, (arrival, waiting)).await
}

async fn join(
    state: &SharedState,
    loc: &'static str,
    (arrival, waiting): (Arrival, Option<String>),
) -> Result<User, Response> {
    let joining =
        joining(arrival).ok_or_else(|| lerr(loc, StatusCode::FORBIDDEN, "auth.inviteOnly"))?;
    if waiting.is_some() {
        return claim(state, loc, joining).await;
    }
    invited_user(state, loc, joining).await
}

// Both are checked before the invite is spent. `create_user`'s UNIQUE constraint is the last word.
async fn account_with_free_names(
    state: &SharedState,
    loc: &'static str,
    arrival: &Arrival,
) -> Result<Option<String>, Response> {
    let waiting = invited_account(state, arrival.invite.as_deref()).await?;
    let names = NameCheck {
        email: arrival.who.email.clone(),
        username: arrival.who.username.clone(),
        own: waiting.clone(),
    };
    names_free(state, loc, names).await?;
    Ok(waiting)
}

async fn first_owner(
    state: &SharedState,
    loc: &'static str,
    arrival: &Arrival,
) -> Result<Option<User>, Response> {
    if !arrival.is_local {
        return Err(lerr(loc, StatusCode::FORBIDDEN, "auth.firstRunLocalOnly"));
    }
    create_owner(state, &arrival.who).await
}

fn joining(arrival: Arrival) -> Option<Joining> {
    let token = arrival.invite.filter(|token| !token.trim().is_empty())?;
    Some(Joining {
        token,
        email: arrival.who.email,
        username: arrival.who.username,
        password: arrival.who.password,
    })
}

async fn invite_open(
    state: &SharedState,
    loc: &'static str,
    token: Option<String>,
) -> Result<(), Response> {
    if !crate::api::sso::sign_in_config(state).password() {
        return Err(lerr(loc, StatusCode::FORBIDDEN, "sso.passwordOff"));
    }
    let Some(token) = token.filter(|t| !t.trim().is_empty()) else {
        return Err(lerr(loc, StatusCode::FORBIDDEN, "auth.inviteOnly"));
    };
    match query(&state.db, move |pool| db::get_invite(&pool, token.trim())).await? {
        Some(invite) if invite.open_at(now_secs()) => Ok(()),
        _ => Err(lerr(loc, StatusCode::FORBIDDEN, "auth.inviteInvalid")),
    }
}

struct NameCheck {
    email: String,
    username: String,
    own: Option<String>,
}

async fn names_free(
    state: &SharedState,
    loc: &'static str,
    check: NameCheck,
) -> Result<(), Response> {
    let NameCheck {
        email,
        username,
        own,
    } = check;
    let mine = own.clone();
    if query(&state.db, move |pool| {
        db::email_taken(&pool, &email, mine.as_deref())
    })
    .await?
    {
        return Err(lerr(loc, StatusCode::CONFLICT, "auth.emailTaken"));
    }
    if query(&state.db, move |pool| {
        db::username_taken(&pool, &username, own.as_deref())
    })
    .await?
    {
        return Err(lerr(loc, StatusCode::CONFLICT, "auth.usernameTaken"));
    }
    Ok(())
}

pub(super) fn from_lan(state: &SharedState, headers: &HeaderMap, addr: &SocketAddr) -> bool {
    let proxies = &state.config.trusted_proxies;
    if unseen_proxy(headers, addr, proxies) || !may_claim(headers, &state.config) {
        return false;
    }
    let ip = client_ip(headers, addr, proxies);
    crate::services::playback::is_lan(
        &ip,
        &crate::services::settings::local_networks(&state.settings),
    )
}

async fn create_owner(state: &SharedState, who: &Registrant) -> Result<Option<User>, Response> {
    let hash = auth::hash_password(&who.password);
    let (email, username) = (who.email.clone(), who.username.clone());
    query(&state.db, move |pool| {
        let owner = db::create_owner_if_first(&pool, &email, &username, &hash)?;
        if let Some(owner) = &owner {
            db::set_whats_new_seen(&pool, &owner.id, crate::VERSION)?;
            db::setup::lead_setup(&pool, &owner.id)?;
        }
        Ok(owner)
    })
    .await
}

async fn invited_user(
    state: &SharedState,
    loc: &'static str,
    joining: Joining,
) -> Result<User, Response> {
    let token = joining.token.clone();
    let permissions = query(&state.db, move |pool| {
        db::consume_invite(&pool, token.trim())
    })
    .await?
    .ok_or_else(|| lerr(loc, StatusCode::FORBIDDEN, "auth.inviteInvalid"))?;
    let hash = auth::hash_password(&joining.password);
    query(&state.db, move |pool| {
        let user = db::create_user(
            &pool,
            &joining.email,
            &joining.username,
            &hash,
            &permissions,
        )?;
        db::set_whats_new_seen(&pool, &user.id, crate::VERSION)?;
        Ok(user)
    })
    .await
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::api::test_support::test_app;

    #[test]
    fn an_account_needs_an_address_a_name_and_eight_letters_of_password() {
        let accepted = |email: &str, username: &str, password: &str| {
            let body = serde_json::json!({
                "email": email, "username": username, "password": password
            });
            registrant(&serde_json::from_value(body).unwrap()).is_some()
        };

        assert!(accepted("ana@test.dev", "ana", "eight888"));
        assert!(!accepted("ana@test.dev", "ana", "seven77"));
        assert!(!accepted("ana", "ana", "eight888"));
        assert!(!accepted("ana@test.dev", " ", "eight888"));
    }

    #[tokio::test]
    async fn an_invite_spent_between_its_check_and_its_use_is_refused() {
        let t = test_app();
        let joining = || Joining {
            token: "spent".into(),
            email: "ana@test.dev".into(),
            username: "ana".into(),
            password: "eight888".into(),
        };

        let new = invited_user(&t.state, "en", joining()).await.unwrap_err();
        let expected = claim(&t.state, "en", joining()).await.unwrap_err();

        assert_eq!([new.status(), expected.status()], [StatusCode::FORBIDDEN; 2]);
    }
}
