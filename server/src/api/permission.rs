use axum::extract::FromRequestParts;
use axum::http::request::Parts;
use axum::http::StatusCode;
use axum::response::Response;

use crate::api::error::lerr;
use crate::api::extract::AuthUser;
use crate::i18n;
use crate::model::{Permission, User};
use crate::state::SharedState;

pub(crate) fn require(user: &User, perm: Permission) -> Result<(), Response> {
    allow(user, user.can(perm))
}

fn allow(user: &User, may: bool) -> Result<(), Response> {
    if may {
        Ok(())
    } else {
        Err(lerr(
            i18n::user_locale(user),
            StatusCode::FORBIDDEN,
            "error.permissionDenied",
        ))
    }
}

macro_rules! holders {
    ($($(#[$doc:meta])* $name:ident: $may:expr;)*) => {$(
        $(#[$doc])*
        pub struct $name(pub User);

        impl $name {
            fn of(user: User) -> Result<Self, Response> {
                let may: fn(&User) -> bool = $may;
                allow(&user, may(&user)).map(|()| Self(user))
            }
        }

        impl FromRequestParts<SharedState> for $name {
            type Rejection = Response;

            async fn from_request_parts(
                parts: &mut Parts,
                state: &SharedState,
            ) -> Result<Self, Self::Rejection> {
                let AuthUser(user) = AuthUser::from_request_parts(parts, state).await?;
                Self::of(user)
            }
        }
    )*};
}

holders! {
    /// The session's account when it holds any management permission, which is
    /// what reading the dashboard takes. Rejects as [`AuthUser`] does, and
    /// with a `403` in the account's language when it holds none.
    AnyAdmin: User::is_any_admin;
    /// [`AnyAdmin`] for `settings.manage`.
    SettingsManager: |user| user.can(Permission::SettingsManage);
    /// [`AnyAdmin`] for `settings.manage` and `users.manage` together: a backup
    /// carries every account and a restore rewrites them.
    ServerManager: |user| {
        user.can(Permission::SettingsManage) && user.can(Permission::UsersManage)
    };
    /// [`AnyAdmin`] for `library.manage`.
    LibraryManager: |user| user.can(Permission::LibraryManage);
    /// [`AnyAdmin`] for `users.manage`.
    UsersManager: |user| user.can(Permission::UsersManage);
    /// [`AnyAdmin`] for `requests.manage`.
    RequestsManager: |user| user.can(Permission::RequestsManage);
    /// [`AnyAdmin`] for `reports.manage`.
    ReportsManager: |user| user.can(Permission::ReportsManage);
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::api::test_support::account;

    type Taken = (Permission, fn(User) -> bool);

    #[test]
    fn each_of_them_takes_the_permission_it_is_named_after_and_no_other() {
        let of: [Taken; 5] = [
            (Permission::SettingsManage, |user| {
                SettingsManager::of(user).is_ok()
            }),
            (Permission::LibraryManage, |user| {
                LibraryManager::of(user).is_ok()
            }),
            (Permission::UsersManage, |user| {
                UsersManager::of(user).is_ok()
            }),
            (Permission::RequestsManage, |user| {
                RequestsManager::of(user).is_ok()
            }),
            (Permission::ReportsManage, |user| {
                ReportsManager::of(user).is_ok()
            }),
        ];

        for (named, takes) in of {
            for (held, _) in of {
                assert_eq!(
                    takes(account("ana", &[held])),
                    named == held,
                    "{named:?} {held:?}"
                );
            }
        }
    }

    #[test]
    fn any_management_permission_reads_the_dashboard_and_playback_alone_does_not() {
        let answer = |held| AnyAdmin::of(account("ana", &[held])).map(|_| ());

        assert!(answer(Permission::ReportsManage).is_ok());
        let refused = answer(Permission::Playback).unwrap_err();
        assert_eq!(refused.status(), StatusCode::FORBIDDEN);
    }
}
