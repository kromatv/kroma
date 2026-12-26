use std::collections::HashSet;

use anyhow::Result;

use kroma_module_host::HostStorage;

use crate::db::WantedRow;
use crate::held::{self, Unit};
use crate::model::{MediaRequest, MonitoredTitle};

use super::title::knows;

/// The episodes of a show that its monitoring knows and keeps no row of: the
/// ones a person switched off.
pub(crate) struct SwitchedOff {
    title: Option<MonitoredTitle>,
    kept: HashSet<Unit>,
}

impl SwitchedOff {
    /// Those of the title `req` asks for, none when nobody monitors it.
    pub(crate) fn of<S: HostStorage>(state: &S, req: &MediaRequest) -> Result<Self> {
        let rows = held::title_rows(state, req.kind, req.tmdb_id)?;
        Ok(Self {
            title: held::monitored(state, req.kind, req.tmdb_id)?,
            kept: rows.iter().map(|row| (row.season, row.episode)).collect(),
        })
    }

    pub(crate) fn holds(&self, row: &WantedRow) -> bool {
        let known = self.title.as_ref().zip(row.season.zip(row.episode));
        known.is_some_and(|(title, (season, episode))| knows(title, season, episode))
            && !self.kept.contains(&(row.season, row.episode))
    }
}
