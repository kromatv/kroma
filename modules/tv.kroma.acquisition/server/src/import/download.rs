//! One completed download, from the folder it was saved in to the library.

use std::path::Path;

use anyhow::Result;

use kroma::host::HostStorage;

use super::content::Content;
use super::filing::Filing;
use super::ledger::{BUSY_BACKOFF, until_it_lands};
use super::naming::resolve_meta;
use super::place::{Placement, Placer};
use super::replace::{Upgrade, drop_replaced};
use super::save_path::reachable_save_path;
use super::shelf::Shelf;
use crate::points::torrents::DownloadRow;

pub(super) fn import_download<S: HostStorage>(state: &S, row: &DownloadRow) -> Result<Vec<String>> {
    let save_path = reachable_save_path(row)?;
    let meta = resolve_meta(state, row)?;
    let content = Content::under(Path::new(save_path), &row.content_rel_paths)?;
    let main_video = content.main_video(save_path)?;
    let shelf = Shelf::open(state, row, &meta)?;
    let mode = placement(state, row)?;
    owe_cleanup(state, row)?;
    let filing = Filing {
        row,
        meta: &meta,
        content: &content,
        main_video,
        shelf: &shelf,
        placer: Placer { host: state, mode },
    };
    land(state, &filing)
}

fn land<S: HostStorage>(state: &S, filing: &Filing) -> Result<Vec<String>> {
    let placed = filing.place_videos()?;
    if filing.placer.mode == Placement::Replace {
        let upgrade = Upgrade {
            row: filing.row,
            placed: &placed,
            library: &filing.shelf.library,
        };
        drop_replaced(state, &upgrade);
    }
    Ok(placed.into_iter().map(|file| file.at).collect())
}

fn placement<S: HostStorage>(state: &S, row: &DownloadRow) -> Result<Placement> {
    if !row.upgrade {
        return Ok(Placement::Skip);
    }
    let replaces = state.setting_bool("acqReplaceOnUpgrade", true)
        && !crate::rules::store::is_beside(state.store(), &row.id)?;
    Ok(if replaces {
        Placement::Replace
    } else {
        Placement::Beside
    })
}

pub(super) fn owe_cleanup<S: HostStorage>(state: &S, row: &DownloadRow) -> Result<()> {
    if !state.setting_bool("acqDeleteAfterImport", false) {
        return Ok(());
    }
    until_it_lands(&BUSY_BACKOFF, "queue download cleanup", || {
        crate::peers::downloads::queue_cleanup(state, &row.id)
    })
}
