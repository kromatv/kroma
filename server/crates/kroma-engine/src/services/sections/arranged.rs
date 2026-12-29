//! How the admin arranged the home: the kinds of row it leaves out, and the
//! order of the ones it shows.

use serde_json::json;

use crate::db::Pool;
use crate::model::Section;
use crate::modules::Arrangement;
use crate::services::reco::order::kind_of;
use crate::services::settings::Settings;

use super::board::Draft;

/// The setting that holds the admin's arrangement, `null` until they make one.
pub const HOME_ROWS_KEY: &str = "homeRows";

/// Every kind of row an admin can hide or move, in the order a home nobody
/// arranged is written in.
pub const ROW_KINDS: [&str; 17] = [
    "new-episodes",
    "for-you",
    "because",
    "trending",
    "genre",
    "spotlight",
    "recent",
    "person",
    "themed",
    "recent-shows",
    "my-list",
    "ai",
    "curated",
    "module",
    "acclaimed",
    "quick",
    "watch-again",
];

const HERO: &str = "hero";
const MY_LIST: &str = "my-list";
const RECENT: [&str; 2] = ["recent", "recent-shows"];

/// The home as the admin arranged it: every account on every device is served
/// it so. With no order, the rows keep the one the server learns.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct ArrangedHome(pub(super) Arrangement);

impl ArrangedHome {
    /// What the admin arranged. A server nobody arranged hides the two rows of
    /// new titles when its owner had turned them off, and nothing else.
    pub fn read(settings: &Settings) -> Self {
        let stored = settings.get(HOME_ROWS_KEY);
        if stored.is_null() {
            return Self::before_any(settings.get_bool("showRecentHome"));
        }
        Self(serde_json::from_value(stored).unwrap_or_default())
    }

    fn before_any(shows_recent: bool) -> Self {
        let hidden = RECENT.iter().filter(|_| !shows_recent);
        Self(Arrangement {
            hidden: hidden.map(ToString::to_string).collect(),
            ..Arrangement::default()
        })
    }

    /// Keeps `wanted` as the admin's arrangement, less the kinds there are none
    /// of and the ones said twice.
    pub fn save(settings: &Settings, pool: &Pool, wanted: &Arrangement) {
        let kept = Arrangement {
            order: known(&wanted.order),
            hidden: known(&wanted.hidden),
        };
        settings.update_json(pool, HOME_ROWS_KEY, |_| json!(kept));
    }

    /// The kinds in the order the admin put them and the ones they hid.
    pub fn arrangement(&self) -> &Arrangement {
        &self.0
    }

    pub(super) fn is_ordered(&self) -> bool {
        !self.0.order.is_empty()
    }

    pub(super) fn arrange(&self, mut drafts: Vec<Draft>) -> Vec<Draft> {
        drafts.retain(|draft| self.0.shows(kind_of(&draft.id)));
        if self.is_ordered() {
            drafts.sort_by_key(|draft| self.place(kind_of(&draft.id)));
        }
        drafts
    }

    fn place(&self, kind: &str) -> usize {
        if kind == HERO {
            return 0;
        }
        self.0.rank(kind).map_or(usize::MAX, |rank| rank + 1)
    }

    /// The row an app is sent bare when the admin hid the saved titles: the
    /// phone app draws them itself when no such row comes.
    pub(super) fn left_bare(&self) -> Option<Section> {
        (!self.0.shows(MY_LIST)).then(|| Section::rail(MY_LIST, String::new(), None, Vec::new()))
    }
}

fn known(kinds: &[String]) -> Vec<String> {
    let mut kept: Vec<String> = Vec::with_capacity(ROW_KINDS.len());
    for kind in kinds {
        if ROW_KINDS.contains(&kind.as_str()) && !kept.contains(kind) {
            kept.push(kind.clone());
        }
    }
    kept
}

#[cfg(test)]
mod tests;
