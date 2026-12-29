//! Account types: users, capability permissions, the public profile-picker
//! shape and registration invites.
//!
//! The JSON shape here is a public contract web/TV clients depend on it, so
//! field names and casing must not drift.

use serde::{Deserialize, Serialize};

pub use kroma_module_wire::{LibraryScope, Permission, User};

/// How an account reads a time of day, wherever its language would say otherwise.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum TimeFormat {
    #[serde(rename = "12h")]
    TwelveHour,
    #[serde(rename = "24h")]
    TwentyFourHour,
}

impl TimeFormat {
    pub fn as_str(self) -> &'static str {
        if self == Self::TwelveHour { "12h" } else { "24h" }
    }

    /// The format stored as `name`, `None` for a name this build does not know.
    pub fn named(name: &str) -> Option<Self> {
        [Self::TwelveHour, Self::TwentyFourHour].into_iter().find(|format| format.as_str() == name)
    }
}

/// The message key naming the role a capability set adds up to, for the admin
/// UI's role badge. A key rather than words, so the client translates it and
/// can match on it.
pub fn role_label(perms: &[Permission]) -> &'static str {
    if perms.contains(&Permission::UsersManage) && perms.contains(&Permission::SettingsManage) {
        "admin.roleOwner"
    } else if perms.contains(&Permission::Playback) {
        "admin.roleMember"
    } else {
        "admin.roleRestricted"
    }
}

/// The publicly-listable subset of a user, surfaced by `GET /api/users` to
/// populate the "Qui regarde ?" profile picker (no email).
#[derive(Debug, Clone, Serialize)]
pub struct PublicUser {
    pub id: String,
    pub username: String,
    #[serde(rename = "avatarUrl", skip_serializing_if = "Option::is_none")]
    pub avatar_url: Option<String>,
    #[serde(rename = "hasPin")]
    pub has_pin: bool,
}

/// A registration invitation created by a user with `users.manage`. After the
/// bootstrap owner, an invite is the only way to create an account.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Invite {
    pub token: String,
    pub permissions: Vec<Permission>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub created_by: Option<String>,
    pub created_at: String,
    pub expires_at: i64,
    pub used: bool,
}

impl Invite {
    /// Whether an account can still be made with it at `now`, in epoch seconds.
    pub fn open_at(&self, now: i64) -> bool {
        !self.used && self.expires_at > now
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn an_invitation_is_open_until_it_is_used_or_expires() {
        let mut invite = Invite {
            token: "t".into(),
            permissions: Vec::new(),
            created_by: None,
            created_at: "2026-01-01T00:00:00Z".into(),
            expires_at: 10,
            used: false,
        };

        assert!(invite.open_at(9));
        assert!(!invite.open_at(10));
        invite.used = true;
        assert!(!invite.open_at(9));
    }

    #[test]
    fn a_time_format_is_stored_by_the_name_it_crosses_the_wire_as() {
        for (format, name) in [(TimeFormat::TwelveHour, "12h"), (TimeFormat::TwentyFourHour, "24h")] {
            assert_eq!(serde_json::to_value(format).unwrap(), name);
            assert_eq!(format.as_str(), name);
            assert_eq!(TimeFormat::named(name), Some(format));
        }
        assert_eq!(TimeFormat::named("36h"), None);
    }

    #[test]
    fn every_permission_parses_back_from_its_stored_key() {
        for perm in Permission::all() {
            let stored = serde_json::to_string(&perm).unwrap();
            let key = stored.trim_matches('"');
            assert_eq!(Permission::parse(key), Some(perm), "{key}");
        }
    }

    #[test]
    fn an_unknown_permission_key_is_ignored_rather_than_failing_the_account() {
        assert_eq!(Permission::parse("modules.manage"), None);
        assert_eq!(Permission::parse(""), None);
    }

    #[test]
    fn the_role_badge_follows_the_capability_set() {
        assert_eq!(role_label(&Permission::all()), "admin.roleOwner");
        assert_eq!(
            role_label(&[Permission::UsersManage, Permission::SettingsManage]),
            "admin.roleOwner"
        );
        assert_eq!(
            role_label(&[Permission::Playback, Permission::RequestsCreate]),
            "admin.roleMember"
        );
        assert_eq!(role_label(&[Permission::RequestsCreate]), "admin.roleRestricted");
        assert_eq!(role_label(&[]), "admin.roleRestricted");
        assert_eq!(role_label(&[Permission::UsersManage]), "admin.roleRestricted");
    }
}
