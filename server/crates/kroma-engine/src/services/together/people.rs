use std::collections::HashSet;

use crate::db;
use crate::domain::flags::Flag;
use crate::domain::together::Watcher;
use crate::domain::User;
use crate::services::account_cache::Profile;
use crate::services::flags;
use crate::services::viewer::Viewer;
use crate::state::SharedState;

/// `user` as the module is told of them, wearing the Kids experience when
/// their `profile` does.
pub fn watcher(user: &User, profile: &Profile) -> Watcher {
    Watcher {
        user_id: user.id.clone(),
        name: user.username.clone(),
        avatar_url: user.avatar_url.clone(),
        kids: profile.wears_kids(),
    }
}

/// Every account but `caller` that may see `item_id`, by its own library
/// grant, maturity ceiling and title rules (PLAY-89), and has the feature,
/// sorted by name.
/// Blocking: it reads the database.
pub fn who_may_watch(
    state: &SharedState,
    item_id: &str,
    caller: &str,
) -> anyhow::Result<Vec<Watcher>> {
    let mut found = watchers(state, item_id, |user| user.id != caller)?;
    found.sort_by_cached_key(|watcher| (watcher.name.to_lowercase(), watcher.user_id.clone()));
    Ok(found)
}

/// Those of `user_ids` who have the feature and may see `item_id`, `by` left
/// out: whom `by` may invite to watch it. An id that names no account is left
/// out too.
/// Blocking: it reads the database.
pub fn invitable(
    state: &SharedState,
    (item_id, by): (&str, &str),
    user_ids: &[String],
) -> anyhow::Result<Vec<Watcher>> {
    let asked: HashSet<&str> = user_ids.iter().map(String::as_str).collect();
    watchers(state, item_id, |user| {
        user.id != by && asked.contains(user.id.as_str())
    })
}

pub(super) fn who_may_see(state: &SharedState, item_id: &str) -> anyhow::Result<HashSet<String>> {
    let found = watchers(state, item_id, |_| true)?;
    Ok(found.into_iter().map(|watcher| watcher.user_id).collect())
}

fn watchers(
    state: &SharedState,
    item_id: &str,
    keep: impl Fn(&User) -> bool,
) -> anyhow::Result<Vec<Watcher>> {
    let Some(title) = db::items_access(&state.db, &[item_id.to_string()])?.remove(item_id) else {
        return Ok(Vec::new());
    };
    let mut found = Vec::new();
    for user in db::household(&state.db)?
        .into_iter()
        .filter(|user| keep(user) && flags::is_on(state, Flag::WatchTogether, user))
    {
        let profile = state.account_cache.profile(&user.id)?;
        let watcher = watcher(&user, &profile);
        if Viewer::of(state, user, profile).sees(&title) {
            found.push(watcher);
        }
    }
    Ok(found)
}
