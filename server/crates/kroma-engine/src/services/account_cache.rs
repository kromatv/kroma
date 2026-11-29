//! The accounts requests are answered for, kept in memory between writes: the
//! user behind a session, and what keeps titles from a profile. An entry
//! answers only while no table it was read from has been written since, so a
//! sign-out, a revoked session or a changed ceiling bites on the next request.

use std::collections::HashMap;

use anyhow::Result;

use crate::db::{self, Generation, Pool, ProfileMaturity};
use crate::domain::{TitleRule, User};
use crate::services::settings;

mod memo;

use memo::{Entry, Memo};

const READ_FROM: &[&str] = &["sessions", "users", "access_tokens", "profile_title_rules"];

/// What a [`Viewer`](crate::services::viewer::Viewer) is built from for one
/// account.
#[derive(Debug, Clone, Default)]
pub struct Profile {
    pub maturity: ProfileMaturity,
    pub rules: HashMap<String, TitleRule>,
    pub kids: bool,
    /// The household owner's region, read only for a profile with no ratings
    /// country of its own.
    pub owner_region: Option<String>,
}

impl Profile {
    /// Whether the profile's sessions wear the Kids experience: a Kids profile
    /// held at 10+ or below (ACCT-130).
    pub fn wears_kids(&self) -> bool {
        self.kids && self.maturity.level.is_kids()
    }
}

/// The sessions and profiles read so far, each kept with the generation of
/// the tables it was read from.
pub struct AccountCache {
    pool: Pool,
    writes: Generation,
    sessions: Memo<User>,
    profiles: Memo<Profile>,
}

impl AccountCache {
    /// A cache over `pool`, watching every table it reads.
    pub fn new(pool: &Pool) -> Self {
        AccountCache {
            pool: pool.clone(),
            writes: pool.watch(READ_FROM),
            sessions: Memo::default(),
            profiles: Memo::default(),
        }
    }

    /// The user behind the live session `token`, when memory holds it.
    pub fn remembered_user(&self, token: &str) -> Option<User> {
        let key = kroma_primitives::sha256_hex(token);
        self.sessions
            .recall(&key, self.writes.current(), unix_now())
    }

    /// The user behind the live session `token`. Blocking: a miss reads the
    /// database.
    pub fn session_user(&self, token: &str) -> Result<Option<User>> {
        self.through(
            &self.sessions,
            kroma_primitives::sha256_hex(token),
            |pool| {
                let live = db::live_session(pool, token)?;
                Ok(live.map(|live| (live.user, live.expires_at)))
            },
        )
    }

    /// `user_id`'s profile, when memory holds it.
    pub fn remembered_profile(&self, user_id: &str) -> Option<Profile> {
        self.profiles
            .recall(user_id, self.writes.current(), unix_now())
    }

    /// `user_id`'s profile. Blocking: a miss reads the database.
    pub fn profile(&self, user_id: &str) -> Result<Profile> {
        let found = self.through(&self.profiles, user_id.to_string(), |pool| {
            Ok(Some((read_profile(pool, user_id)?, i64::MAX)))
        })?;
        Ok(found.unwrap_or_default())
    }

    fn through<V: Clone>(
        &self,
        memo: &Memo<V>,
        key: String,
        read: impl FnOnce(&Pool) -> Result<Option<(V, i64)>>,
    ) -> Result<Option<V>> {
        let read_at = self.writes.current();
        if let Some(value) = memo.recall(&key, read_at, unix_now()) {
            return Ok(Some(value));
        }
        let Some((value, until)) = read(&self.pool)? else {
            return Ok(None);
        };
        let entry = Entry {
            value: value.clone(),
            until,
        };
        memo.keep(read_at, key, entry);
        Ok(Some(value))
    }
}

fn read_profile(pool: &Pool, user_id: &str) -> Result<Profile> {
    let maturity = db::profile_maturity(pool, user_id)?;
    let owner_region = match maturity.ratings_country {
        Some(_) => None,
        None => settings::owner_region(pool),
    };
    Ok(Profile {
        rules: db::title_rules(pool, user_id)?,
        kids: db::is_kids_profile(pool, user_id)?,
        maturity,
        owner_region,
    })
}

fn unix_now() -> i64 {
    time::OffsetDateTime::now_utc().unix_timestamp()
}

#[cfg(test)]
mod tests;
