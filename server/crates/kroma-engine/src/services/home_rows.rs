//! Rows a module adds to a viewer's home. The core asks every module answering
//! the `home-row` point, reads a small answer from each within a second, and
//! renders each row's words in the viewer's language from the module's own
//! catalogs. What the rows hold is checked against the catalogue by the page.

use std::collections::{BTreeMap, HashSet};
use std::sync::Arc;
use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::modules::Arrangement;
use crate::point::{Allowance, Point};
use crate::services::notify::types::{Wording, module_catalogs};

/// The bare point the core asks for a viewer's home rows.
pub const POINT: &str = "home-row";

/// The most rows the core takes from one module.
pub const MAX_ROWS: usize = 2;

/// The most titles the core reads from one row.
pub const MAX_IDS: usize = 40;

/// The most rows the modules add to one home, all modules together.
pub const MAX_ALL_ROWS: usize = 4;

const METHOD: &str = "rows";
const PAGE: &str = "home";
const MAX_ID_CHARS: usize = 64;
const ROWS: Allowance = Allowance {
    seconds: 1,
    bytes: 64 * 1024,
};
const BUDGET: Duration = Duration::from_secs(1);

/// The catalogs a module ships, as `(language, JSON)`, by module id.
pub type Catalogs = Arc<dyn Fn(&str) -> Vec<(String, String)> + Send + Sync>;

/// The modules answering the `home-row` point, and where their words are read.
pub struct HomeRows {
    point: Point,
    catalogs: Catalogs,
}

/// One row a module asked for, its words in the viewer's language.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ModuleRow {
    pub module: String,
    pub id: String,
    pub title: String,
    pub reason: Option<String>,
    pub ids: Vec<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct Ask<'a> {
    user_id: &'a str,
    locale: &'a str,
    page: &'static str,
    limit: usize,
}

#[derive(Deserialize, Default)]
#[serde(default)]
struct Answer {
    rows: Vec<Row>,
}

#[derive(Deserialize, Default)]
#[serde(default)]
struct Row {
    id: String,
    title: Words,
    reason: Option<Words>,
    ids: Vec<String>,
}

#[derive(Deserialize, Default)]
#[serde(default)]
struct Words {
    key: String,
    params: BTreeMap<String, Value>,
}

impl HomeRows {
    pub fn new(point: Point, catalogs: Catalogs) -> Self {
        Self { point, catalogs }
    }

    /// Whether a module adds rows to the homes.
    pub fn are_added(&self) -> bool {
        !self.point.answering().is_empty()
    }

    /// Every answering module's rows for `user_id`, in `locale`: at most
    /// [`MAX_ROWS`] from each and [`MAX_ALL_ROWS`] in all, of at most
    /// [`MAX_IDS`] titles. The modules are asked in the order `arrangement`
    /// puts them, and a module it hides is not asked. A module that fails,
    /// refuses, is late or answers past its allowance adds none, and no module
    /// is asked once a second has gone on the others or the rows are full.
    pub fn rows(&self, user_id: &str, locale: &str, arrangement: &Arrangement) -> Vec<ModuleRow> {
        let ask = Ask {
            user_id,
            locale,
            page: PAGE,
            limit: MAX_ROWS,
        };
        self.rows_within(&ask, arrangement, BUDGET)
    }

    fn rows_within(&self, ask: &Ask, arrangement: &Arrangement, budget: Duration) -> Vec<ModuleRow> {
        let started = Instant::now();
        arrangement
            .arrange(self.point.answering(), String::as_str)
            .into_iter()
            .take_while(|_| started.elapsed() < budget)
            .flat_map(|module| self.rows_of(&module, ask))
            .take(MAX_ALL_ROWS)
            .collect()
    }

    fn rows_of(&self, module: &str, ask: &Ask) -> Vec<ModuleRow> {
        let Some(answer) = self.answer_of(module, ask) else {
            return Vec::new();
        };
        let catalogs = module_catalogs(module, &(self.catalogs)(module));
        let wording = Wording::of(catalogs.as_ref());
        kept(answer.rows)
            .into_iter()
            .map(|row| row.rendered(module, &wording, ask.locale))
            .collect()
    }

    fn answer_of(&self, module: &str, ask: &Ask) -> Option<Answer> {
        self.point
            .bytes_from(module, METHOD, ask, ROWS)
            .map_err(|silence| format!("{silence:?}"))
            .and_then(|bytes| answer_in(&bytes))
            .inspect_err(
                |error| tracing::warn!(module, %error, "a module's home rows are left out"),
            )
            .ok()
    }
}

fn answer_in(bytes: &[u8]) -> Result<Answer, String> {
    serde_json::from_slice::<Result<Answer, String>>(bytes).map_err(|e| e.to_string())?
}

fn kept(rows: Vec<Row>) -> Vec<Row> {
    let mut named = HashSet::new();
    rows.into_iter()
        .filter(|row| {
            is_kebab(&row.id) && !row.title.key.is_empty() && named.insert(row.id.clone())
        })
        .take(MAX_ROWS)
        .collect()
}

fn is_kebab(id: &str) -> bool {
    id.len() <= MAX_ID_CHARS
        && id.split('-').all(|part| {
            !part.is_empty()
                && part
                    .bytes()
                    .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit())
        })
}

impl Words {
    fn said(&self, wording: &Wording, locale: &str) -> String {
        wording.filled(locale, &self.key, &self.params)
    }
}

impl Row {
    fn rendered(self, module: &str, wording: &Wording, locale: &str) -> ModuleRow {
        let reason = self.reason.filter(|reason| !reason.key.is_empty());
        ModuleRow {
            module: module.to_string(),
            title: self.title.said(wording, locale),
            reason: reason.map(|reason| reason.said(wording, locale)),
            ids: self.ids.into_iter().take(MAX_IDS).collect(),
            id: self.id,
        }
    }
}

#[cfg(test)]
mod tests;
