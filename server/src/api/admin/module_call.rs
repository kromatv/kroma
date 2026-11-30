use std::sync::Arc;

use axum::Extension;
use axum::extract::{FromRequestParts, Path};
use axum::http::request::Parts;
use axum::response::{IntoResponse, Response};
use kroma_module_supervisor::Supervisor;

use crate::api::extract::AuthUser;
use crate::model::{Permission, User};
use crate::state::SharedState;

/// The module an admin route names by its `{id}`, asked by an account that
/// manages settings, and the supervisor that runs it. Rejects as [`AuthUser`]
/// does, then with 403 for a caller without `settings.manage`.
pub(crate) struct ModuleCall {
    pub user: User,
    pub id: String,
    pub supervisor: Arc<Supervisor>,
}

impl FromRequestParts<SharedState> for ModuleCall {
    type Rejection = Response;

    async fn from_request_parts(
        parts: &mut Parts,
        state: &SharedState,
    ) -> Result<Self, Self::Rejection> {
        let AuthUser(user) = AuthUser::from_request_parts(parts, state).await?;
        super::require(&user, Permission::SettingsManage)?;
        let Path(id) = Path::<String>::from_request_parts(parts, state)
            .await
            .map_err(IntoResponse::into_response)?;
        let Extension(supervisor) = Extension::<Arc<Supervisor>>::from_request_parts(parts, state)
            .await
            .map_err(IntoResponse::into_response)?;
        Ok(Self {
            user,
            id,
            supervisor,
        })
    }
}
