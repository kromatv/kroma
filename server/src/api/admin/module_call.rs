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
/// manages settings, and the `T` the router holds for such routes as an
/// `Extension<Arc<T>>`. Rejects as [`AuthUser`] does, then with 403 for a
/// caller without `settings.manage`.
pub(crate) struct ManagedModule<T> {
    pub user: User,
    pub id: String,
    pub held: Arc<T>,
}

/// [`ManagedModule`] with the supervisor that runs the module.
pub(crate) type ModuleCall = ManagedModule<Supervisor>;

impl<T: Send + Sync + 'static> FromRequestParts<SharedState> for ManagedModule<T> {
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
        let Extension(held) = Extension::<Arc<T>>::from_request_parts(parts, state)
            .await
            .map_err(IntoResponse::into_response)?;
        Ok(Self { user, id, held })
    }
}
