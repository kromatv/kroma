//! Whether a person a provider vouched for may come in, and as whom. The
//! provider says who they are; everything here is this server's decision.

mod account;
mod approve;
mod invited;
mod sign_in;

use anyhow::Result;

use self::sign_in::SignIn;
use super::flows::Intent;
use super::person::Person;
use crate::db::{self, Pool, ProviderIdentity};
use crate::services::settings::Provider;

pub use self::account::free_username;
pub use self::approve::{approve, Approval, Approved};

pub const MAX_WAITING_REQUESTS: i64 = 20;
pub const REQUEST_TTL_SECS: i64 = 30 * 24 * 3600;

/// One person at one provider.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Identity {
    pub issuer: String,
    pub person: Person,
}

impl Identity {
    fn stored<'a>(&'a self, label: &'a str) -> ProviderIdentity<'a> {
        ProviderIdentity {
            issuer: &self.issuer,
            subject: &self.person.subject,
            label,
        }
    }
}

/// Why a known-good identity is not an account yet. Each of these can still
/// end in one: the person signs in another way and claims the identity.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Waiting {
    /// A join request is with the admins. `filed` is false when it already was.
    Requested { filed: bool },
    /// An account already uses this email address.
    EmailTaken,
    /// This provider admits new people by invitation only.
    InvitationOnly,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Refusal {
    /// Not in any of the groups the provider requires.
    Group,
    /// An admin declined this identity.
    Blocked,
    /// Too many join requests are waiting already.
    Full,
    /// The provider sent no email address to create an account with.
    NoEmail,
    InviteInvalid,
    /// The identity belongs to another account.
    LinkedElsewhere,
}

/// What an admin's test sign-in showed.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct TestReport {
    pub person: Person,
    /// Whether this person would pass the provider's required groups.
    pub admitted: bool,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Outcome {
    /// `created` is true the first time the person comes in: the account was
    /// made for them now, or it waited on the invitation they just redeemed.
    SignedIn {
        user_id: String,
        created: bool,
    },
    Waiting(Waiting, Identity),
    Refused(Refusal),
    /// The conversation with the provider broke down. Carries a code that
    /// names where, see [`super::identify::IdentifyError::code`].
    Failed(String),
    /// The identity is `user_id`'s once the flow is collected. Nothing is
    /// written before that: whoever holds both halves of the flow is the one
    /// who began it, and the person at the provider may be somebody else.
    Linking {
        user_id: String,
        identity: Identity,
    },
    Tested(TestReport),
}

impl Outcome {
    /// Whether an account can still take this outcome's identity as its own.
    pub fn can_be_claimed(&self) -> bool {
        matches!(self, Outcome::Waiting(..))
    }
}

/// Gives `identity` to `user_id`, and says whether it is theirs now. Linking
/// the identity an account already holds is not an error; `false` is for one
/// that belongs to somebody else.
pub fn link(pool: &Pool, user_id: &str, identity: &Identity) -> Result<bool> {
    let label = identity.person.label();
    let linked = db::link_identity(pool, user_id, &identity.stored(&label))?;
    let ours = linked
        || db::identity_user(pool, &identity.issuer, &identity.person.subject)?
            .is_some_and(|owner| owner.id == user_id);
    if ours {
        db::settle_join_request(pool, &identity.issuer, &identity.person.subject)?;
    }
    Ok(ours)
}

/// Decides what a verified identity gets. A test admits nobody and reports
/// what it saw; anything else passes the provider's required groups first. A
/// link is decided here and written by [`link`] when the flow is collected.
pub fn admit(
    pool: &Pool,
    provider: &Provider,
    identity: Identity,
    intent: &Intent,
    now: i64,
) -> Result<Outcome> {
    let admitted = identity.person.is_in_one_of(&provider.required_groups);
    match intent {
        Intent::Test { .. } => Ok(Outcome::Tested(TestReport {
            person: identity.person,
            admitted,
        })),
        _ if !admitted => Ok(Outcome::Refused(Refusal::Group)),
        Intent::Link { user_id } => Ok(Outcome::Linking {
            user_id: user_id.clone(),
            identity,
        }),
        Intent::SignIn { invite } => SignIn {
            pool,
            provider,
            now,
        }
        .decide(identity, invite.as_deref()),
    }
}

#[cfg(test)]
mod tests;
