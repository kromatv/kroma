use anyhow::Result;
use kroma_domain::{LibraryScope, Permission};

use super::{Identity, Outcome, Refusal};
use crate::db::{self, NewMember, Pool};

/// `suggested` when no account has it, else the first of `suggested2`,
/// `suggested3`, ... that none has.
pub fn free_username(pool: &Pool, suggested: &str) -> Result<String> {
    let mut name = suggested.to_string();
    let mut next = 2;
    while db::username_taken(pool, &name, None)? {
        name = format!("{suggested}{next}");
        next += 1;
    }
    Ok(name)
}

pub(super) struct Membership<'a> {
    pub(super) email: &'a str,
    pub(super) permissions: &'a [Permission],
    pub(super) libraries: &'a LibraryScope,
}

pub(super) fn create(pool: &Pool, identity: &Identity, member: &Membership) -> Result<Outcome> {
    let username = free_username(pool, &identity.person.suggested_username())?;
    let label = identity.person.label();
    let created = db::create_member_with_identity(
        pool,
        &NewMember {
            email: member.email,
            username: &username,
            permissions: member.permissions,
            libraries: member.libraries,
        },
        &identity.stored(&label),
    )?;
    db::settle_join_request(pool, &identity.issuer, &identity.person.subject)?;
    Ok(match created {
        Some(user) => Outcome::SignedIn {
            user_id: user.id,
            created: true,
        },
        None => Outcome::Refused(Refusal::LinkedElsewhere),
    })
}
