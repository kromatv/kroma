//! Library file organization: Sonarr/Radarr-style naming ([`naming`]) and the
//! bulk rename tool that moves existing library files to match the configured
//! templates. Item logical ids are derived from the parsed title+year, not the
//! path, so renaming to a cleaner (still-parseable) name preserves watched
//! state / progress / my-list.

mod expected;
mod files;
mod sample;

// The naming engine is the `kroma-naming` library, shared
// with acquisition's import; re-exported here so this crate's own callers keep
// using crate::organize::naming.
pub use kroma_naming as naming;

pub use sample::sample;

use std::collections::HashMap;
use std::path::PathBuf;

use anyhow::Result;

use kroma::db;
use kroma::domain::{Kind, MediaFile, MediaItem};

use crate::dtos::{OrganizeMove, OrganizePlan, OrganizeResult};
use kroma::host::HostStorage;

use expected::show_info;
use files::{current_abs, library_root, move_file, prune_empty_dirs};
use naming::NamingTemplates;

// Everything both walks below read: templates, library roots, show titles and
// the item list.
struct OrganizeInputs {
    tpl: NamingTemplates,
    folders: HashMap<String, Vec<PathBuf>>,
    shows_by_id: HashMap<String, (String, Option<u32>)>,
    items: Vec<MediaItem>,
}

fn inputs<S: HostStorage>(state: &S) -> Result<OrganizeInputs> {
    let shows = db::list_shows(state.db(), None)?;
    Ok(OrganizeInputs {
        tpl: NamingTemplates::read(|k, d| state.setting_str(k, d)),
        folders: state
            .library_folders()
            .into_iter()
            .map(|d| (d.id, d.folders.into_iter().map(PathBuf::from).collect()))
            .collect(),
        shows_by_id: show_info(&shows),
        items: db::list_items(state.db(), None)?,
    })
}

// Where one library file is, and where the templates put it.
struct Placed {
    title: String,
    kind: &'static str,
    root: PathBuf,
    from: PathBuf,
    to: PathBuf,
}

impl OrganizeInputs {
    // Every file the templates have a name for.
    fn placed(&self) -> impl Iterator<Item = Placed> + '_ {
        self.items.iter().flat_map(|item| {
            let place = |file| self.place(item, file);
            item.files.iter().filter_map(place)
        })
    }

    fn place(&self, item: &MediaItem, file: &MediaFile) -> Option<Placed> {
        let from = current_abs(file)?;
        let root = library_root(&self.folders, &item.library, &from)?;
        let (expected, title) = self.expected(item, file)?;
        Some(Placed {
            title,
            kind: match item.kind {
                Kind::Episode => "episode",
                Kind::Movie | Kind::Video => "movie",
            },
            to: root.join(expected),
            root,
            from,
        })
    }
}

impl Placed {
    fn is_in_place(&self) -> bool {
        self.from == self.to
    }

    fn planned(&self) -> OrganizeMove {
        let shown = |path: &PathBuf| path.trim_prefix(&self.root).to_string_lossy().into_owned();
        OrganizeMove {
            title: self.title.clone(),
            kind: self.kind.into(),
            from: shown(&self.from),
            to: shown(&self.to),
        }
    }
}

/// Compute the rename plan: every library file whose current path doesn't match
/// the configured templates. Non-destructive.
pub fn plan<S: HostStorage>(state: &S) -> Result<OrganizePlan> {
    let (in_place, misplaced): (Vec<Placed>, Vec<Placed>) =
        inputs(state)?.placed().partition(Placed::is_in_place);
    let mut moves: Vec<OrganizeMove> = misplaced.iter().map(Placed::planned).collect();
    // Stable, readable order.
    moves.sort_by(|a, b| a.to.cmp(&b.to));
    Ok(OrganizePlan {
        total_files: (in_place.len() + moves.len()) as u32,
        matching: in_place.len() as u32,
        moves,
    })
}

/// Apply the rename plan: recompute + move every mismatched file (same-filesystem
/// rename preserves the inode; item ids are title/year-based so watched/progress
/// survive). Emptied source folders are pruned; a scan is chained afterward.
pub fn apply<S: HostStorage>(state: &S, log: &dyn Fn(String)) -> Result<OrganizeResult> {
    let mut result = OrganizeResult {
        moved: 0,
        failed: 0,
        errors: Vec::new(),
    };
    for file in inputs(state)?.placed().filter(|file| !file.is_in_place()) {
        let Placed {
            title, from, to, ..
        } = &file;
        match move_file(from, to) {
            Ok(()) => {
                log(format!("{title}: {} -> {}", from.display(), to.display()));
                result.moved += 1;
                prune_empty_dirs(from.parent(), &file.root);
            }
            Err(e) => {
                result.failed += 1;
                result.errors.push(format!("{title}: {e:#}"));
            }
        }
    }
    if result.moved > 0 {
        state.trigger_job("library.scan", "organize");
    }
    Ok(result)
}

#[cfg(test)]
mod tests;
