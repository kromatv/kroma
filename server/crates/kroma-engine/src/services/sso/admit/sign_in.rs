use anyhow::Result;

use super::account::{create, Membership};
use super::{invited, Identity, Outcome, Refusal, Waiting, MAX_WAITING_REQUESTS, REQUEST_TTL_SECS};
use crate::db::{self, Applicant, Filed, Pool, WaitingList};
use crate::services::settings::{NewPeople, Provider};

pub(super) struct SignIn<'a> {
    pub(super) pool: &'a Pool,
    pub(super) provider: &'a Provider,
    pub(super) now: i64,
}

impl SignIn<'_> {
    pub(super) fn decide(&self, identity: Identity, invite: Option<&str>) -> Result<Outcome> {
        if let Some(known) = self.known(&identity)? {
            return Ok(known);
        }
        let Some(email) = identity.person.email.clone() else {
            return Ok(Outcome::Refused(Refusal::NoEmail));
        };
        let account = invited::waiting_account(self.pool, invite)?;
        if db::email_taken(self.pool, &email, account.as_deref())? {
            return Ok(Outcome::Waiting(Waiting::EmailTaken, identity));
        }
        match (invite, account) {
            (Some(invite), Some(_)) => invited::claim(self.pool, &identity, &email, invite),
            (Some(invite), None) => invited::join(self.pool, &identity, &email, invite),
            (None, _) => self.uninvited(identity, &email),
        }
    }

    fn known(&self, identity: &Identity) -> Result<Option<Outcome>> {
        let (issuer, subject) = (&identity.issuer, &identity.person.subject);
        if let Some(user) = db::identity_user(self.pool, issuer, subject)? {
            return Ok(Some(Outcome::SignedIn {
                user_id: user.id,
                created: false,
            }));
        }
        let blocked = db::is_identity_blocked(self.pool, issuer, subject)?;
        Ok(blocked.then_some(Outcome::Refused(Refusal::Blocked)))
    }

    fn uninvited(&self, identity: Identity, email: &str) -> Result<Outcome> {
        match self.provider.new_people {
            NewPeople::Create => create(
                self.pool,
                &identity,
                &Membership {
                    email,
                    permissions: &self.provider.permissions,
                    libraries: &self.provider.libraries,
                },
            ),
            NewPeople::Invite => Ok(Outcome::Waiting(Waiting::InvitationOnly, identity)),
            NewPeople::Ask => self.ask(identity, email),
        }
    }

    pub(super) fn ask(&self, identity: Identity, email: &str) -> Result<Outcome> {
        let filed = db::file_join_request(
            self.pool,
            &Applicant {
                issuer: &identity.issuer,
                subject: &identity.person.subject,
                username: &identity.person.suggested_username(),
                email,
                name: identity.person.name.as_deref(),
            },
            &WaitingList {
                now: self.now,
                expired_before: self.now - REQUEST_TTL_SECS,
                max_waiting: MAX_WAITING_REQUESTS,
            },
        )?;
        let requested = |filed| Outcome::Waiting(Waiting::Requested { filed }, identity);
        Ok(match filed {
            Filed::New => requested(true),
            Filed::AlreadyWaiting => requested(false),
            Filed::Blocked => Outcome::Refused(Refusal::Blocked),
            Filed::Full => Outcome::Refused(Refusal::Full),
        })
    }
}
