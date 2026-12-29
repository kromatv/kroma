use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};

use crate::api::extract::session_user;
use crate::api::util::query;
use crate::api::visibility::{self, sees_named_title};
use crate::db;
use crate::infra::events::{NamedTitle, Reader};
use crate::model::{Permission, User};
use crate::services::lan_requests::Listener;
use crate::services::playback::classify_network;
use crate::services::settings;
use crate::state::SharedState;

pub(super) struct Viewer {
    pub(super) account: visibility::Viewer,
    pub(super) credential: Credential,
    pub(super) network: String,
    pub(super) ip: String,
}

pub(super) enum Credential {
    Device(String),
    Session(String),
}

impl Credential {
    pub(super) async fn of(state: &SharedState, session: String) -> Credential {
        let token = session.clone();
        match query(&state.db, move |pool| db::session_device_id(&pool, &token)).await {
            Ok(Some(device)) => Credential::Device(device),
            _ => Credential::Session(session),
        }
    }

    async fn account(&self, state: &SharedState) -> Result<Option<User>, Response> {
        match self {
            Credential::Device(device) => {
                let device = device.clone();
                query(&state.db, move |pool| {
                    db::access_token_user_by_id(&pool, &device)
                })
                .await
            }
            Credential::Session(token) => session_user(state, token.clone()).await,
        }
    }
}

impl Viewer {
    pub(super) async fn signed_in(
        state: &SharedState,
        (token, ip): (String, String),
    ) -> Result<Viewer, Response> {
        let Ok(Some(user)) = session_user(state, token.clone()).await else {
            return Err((StatusCode::UNAUTHORIZED, "invalid or expired session").into_response());
        };
        Ok(Viewer {
            account: visibility::viewer_of(state, user).await?,
            credential: Credential::of(state, token).await,
            network: classify_network(&ip, &settings::local_networks(&state.settings)),
            ip,
        })
    }

    pub(super) fn id(&self) -> &str {
        &self.account.user.id
    }

    pub(super) fn user(&self) -> &User {
        &self.account.user
    }

    pub(super) fn television(&self) -> Option<Listener> {
        match &self.credential {
            Credential::Device(device) => Some(Listener {
                device: device.clone(),
                account: self.id().to_string(),
            }),
            Credential::Session(_) => None,
        }
    }

    pub(super) fn can_cast(&self) -> bool {
        self.user().can(Permission::Playback)
    }

    pub(super) fn is_admin(&self) -> bool {
        self.user().is_any_admin()
    }

    // A database that cannot answer signs nobody out.
    pub(super) async fn still_signed_in(&mut self, state: &SharedState) -> bool {
        match self.account_now(state).await {
            Ok(Some(account)) => self.account = account,
            Ok(None) => return false,
            Err(_) => {}
        }
        true
    }

    async fn account_now(
        &self,
        state: &SharedState,
    ) -> Result<Option<visibility::Viewer>, Response> {
        let user = self.credential.account(state).await?;
        let Some(user) = user.filter(|user| user.id == self.id()) else {
            return Ok(None);
        };
        visibility::viewer_of(state, user).await.map(Some)
    }
}

pub(super) struct Reading<'a> {
    pub(super) state: &'a SharedState,
    pub(super) who: &'a Viewer,
    pub(super) connection: u64,
}

impl Reader for Reading<'_> {
    fn id(&self) -> &str {
        self.who.id()
    }

    fn connection(&self) -> u64 {
        self.connection
    }

    fn is_admin(&self) -> bool {
        self.who.is_admin()
    }

    async fn sees(&self, title: &NamedTitle) -> bool {
        sees_named_title(self.state, &self.who.account, title).await
    }
}
