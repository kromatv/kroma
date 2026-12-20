use std::collections::HashSet;

use crate::db;
use crate::domain::together::Watcher;
use crate::domain::User;
use crate::services::viewer::Viewer;
use crate::state::SharedState;

/// Every account but `caller` that may see `item_id`, by its own library
/// grant, maturity ceiling and title rules (PLAY-89), sorted by name.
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

/// Those of `user_ids` who may see `item_id`, `by` left out: whom `by` may
/// invite to watch it. An id that names no account is left out too.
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
        .filter(|user| keep(user))
    {
        let viewer = Viewer::load(state, user)?;
        if viewer.sees(&title) {
            found.push(Watcher::from(&viewer.user));
        }
    }
    Ok(found)
}
