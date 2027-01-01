use std::collections::{HashMap, HashSet};

use anyhow::Result;

use crate::db::pipeline::stage_statuses;
use crate::db::{self, Pool};

pub(super) type Recorded = (String, Option<String>);
pub(super) type Ledger = HashMap<String, Recorded>;

#[derive(Default)]
pub(super) struct Ledgers {
    pub(super) probed: HashSet<String>,
    pub(super) embedded: HashSet<String>,
    pub(super) metadata: Ledger,
    pub(super) storyboard: Ledger,
    pub(super) preview: Ledger,
    pub(super) songs: Ledger,
    pub(super) faces: Ledger,
    pub(super) subtitles: Ledger,
    pub(super) embed: Ledger,
    pub(super) markers: Ledger,
    pub(super) credits: Ledger,
}

impl Ledgers {
    pub(super) fn load(pool: &Pool) -> Result<Self> {
        Ok(Self {
            probed: db::probed_item_ids(pool)?,
            embedded: db::item_ids_with_vector(pool)?,
            metadata: stage_statuses(pool, "metadata")?,
            storyboard: stage_statuses(pool, "storyboard")?,
            preview: stage_statuses(pool, "preview")?,
            songs: stage_statuses(pool, "songs")?,
            faces: stage_statuses(pool, "faces")?,
            subtitles: stage_statuses(pool, "subtitles")?,
            embed: stage_statuses(pool, "embed")?,
            markers: stage_statuses(pool, "markers")?,
            credits: stage_statuses(pool, "credits")?,
        })
    }

    pub(super) fn season_markers(&self, show_id: &str, season: i64) -> Option<&Recorded> {
        self.markers.get(&format!("{show_id}#{season}"))
    }
}

pub(super) fn is_done(recorded: Option<&Recorded>) -> bool {
    recorded.is_some_and(|(status, _)| status == "done")
}
