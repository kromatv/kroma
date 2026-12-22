use anyhow::Result;
use kroma_domain::{LibraryScope, Permission, User};

use super::free_username;
use crate::db::{self, JoinRequest, NewMember, Pool, ProviderIdentity};

/// What an admin gives a person whose join request they approve.
pub struct Approval<'a> {
    pub username: Option<&'a str>,
    pub permissions: &'a [Permission],
    pub libraries: &'a LibraryScope,
}

#[derive(Debug, Clone)]
pub enum Approved {
    Member(Box<User>),
    /// No waiting request under that id.
    Gone,
    EmailTaken,
    UsernameTaken,
}

/// Turns a waiting join request into an account that signs in as the identity
/// that asked. A username the admin typed must be free; the provider's
/// suggestion gets the next free number.
pub fn approve(pool: &Pool, request_id: &str, approval: &Approval) -> Result<Approved> {
    let Some(request) = db::join_request(pool, request_id)?.filter(|r| !r.blocked) else {
        return Ok(Approved::Gone);
    };
    if db::find_user_by_email(pool, &request.email)?.is_some() {
        return Ok(Approved::EmailTaken);
    }
    let Some(username) = username_for(pool, &request, approval.username)? else {
        return Ok(Approved::UsernameTaken);
    };
    let created = db::create_member_with_identity(
        pool,
        &NewMember {
            email: &request.email,
            username: &username,
            permissions: approval.permissions,
            libraries: approval.libraries,
        },
        &ProviderIdentity {
            issuer: &request.issuer,
            subject: &request.subject,
            label: &request.email,
        },
    )?;
    db::delete_join_request(pool, &request.id)?;
    Ok(created.map_or(Approved::Gone, |user| Approved::Member(Box::new(user))))
}

fn username_for(pool: &Pool, request: &JoinRequest, typed: Option<&str>) -> Result<Option<String>> {
    match typed.map(str::trim).filter(|name| !name.is_empty()) {
        Some(typed) => Ok((!db::username_taken(pool, typed, None)?).then(|| typed.to_string())),
        None => free_username(pool, &request.username).map(Some),
    }
}

#[cfg(test)]
mod tests;
