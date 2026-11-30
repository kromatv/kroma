use std::convert::Infallible;
use std::ops::Deref;

use axum::extract::{FromRef, FromRequestParts, OptionalFromRequestParts};
use axum::http::request::Parts;
use axum::response::Response;
use kroma_module_host::{AuthUser, OptionalAuthUser};
use kroma_module_wire::Permission;

use crate::{Error, Host, Result};

/// The signed-in account a request is made for, resolved through the host from
/// its bearer token. A request without a live session is refused with `401`;
/// a route that answers anyone takes `Option<User>` instead.
pub struct User(kroma_module_wire::User);

impl User {
    /// `Ok` when the account holds `permission`, else the host's `403`.
    pub fn require(&self, permission: Permission) -> Result {
        if self.0.can(permission) {
            Ok(())
        } else {
            Err(Error::forbidden())
        }
    }

    pub fn into_inner(self) -> kroma_module_wire::User {
        self.0
    }
}

impl From<kroma_module_wire::User> for User {
    fn from(user: kroma_module_wire::User) -> Self {
        Self(user)
    }
}

impl Deref for User {
    type Target = kroma_module_wire::User;

    fn deref(&self) -> &kroma_module_wire::User {
        &self.0
    }
}

impl<S: Send + Sync> FromRequestParts<S> for User
where
    Host: FromRef<S>,
{
    type Rejection = Response;

    async fn from_request_parts(parts: &mut Parts, state: &S) -> Result<Self, Response> {
        let AuthUser(user) = AuthUser::from_request_parts(parts, &Host::from_ref(state)).await?;
        Ok(Self(user))
    }
}

impl<S: Send + Sync> OptionalFromRequestParts<S> for User
where
    Host: FromRef<S>,
{
    type Rejection = Infallible;

    async fn from_request_parts(parts: &mut Parts, state: &S) -> Result<Option<Self>, Infallible> {
        let Ok(OptionalAuthUser(user)) =
            OptionalAuthUser::from_request_parts(parts, &Host::from_ref(state)).await;
        Ok(user.map(Self))
    }
}

#[cfg(test)]
mod tests;
