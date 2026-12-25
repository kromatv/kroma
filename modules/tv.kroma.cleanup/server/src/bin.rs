//! The recycle bin of the server, and what keeps this module from using it.

use kroma::prelude::*;
use kroma::primitives::folders;
use kroma::tracing::info;
use kroma::Host;
use kroma_recycle::{days_kept, Bin};

use crate::disk;

/// Why nothing can be removed for now.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, kroma::Wire)]
#[serde(rename_all = "camelCase")]
pub enum BinProblem {
    NotChosen,
    /// Chosen so recently that the host has not opened it to this module yet,
    /// or not a folder of the server at all.
    Opening,
    InLibrary,
    Unreachable,
}

/// The bin as the page shows it. `library` names the library it overlaps.
#[kroma::dto]
pub struct BinState {
    pub folder: Option<String>,
    pub days: i64,
    pub problem: Option<BinProblem>,
    pub library: Option<String>,
}

/// The bin, once nothing keeps this module from using it.
pub fn usable(host: &Host) -> Option<Bin> {
    Bin::chosen(host).filter(|bin| trouble(host, bin).is_none())
}

#[kroma::get("/bin", requires = "settings.manage")]
pub async fn bin(ctx: Ctx) -> Result<BinState> {
    let host = Host::from(ctx);
    kroma::blocking(move || Ok(state(&host))).await
}

/// How many days what is removed waits before it is deleted.
pub fn days(host: &Host) -> i64 {
    i64::try_from(days_kept(host)).unwrap_or(i64::MAX)
}

fn state(host: &Host) -> BinState {
    let bin = Bin::chosen(host);
    let (problem, library) = match &bin {
        Some(bin) => trouble(host, bin).unzip(),
        None => (Some(BinProblem::NotChosen), None),
    };
    BinState {
        folder: bin.map(|bin| bin.folder().to_string_lossy().into_owned()),
        days: days(host),
        problem,
        library: library.flatten(),
    }
}

fn trouble(host: &Host, bin: &Bin) -> Option<(BinProblem, Option<String>)> {
    let folder = bin.folder().to_string_lossy();
    let libraries = host.library_folders().into_iter();
    let overlapped = libraries
        .filter(|library| {
            library
                .folders
                .iter()
                .any(|one| folders::overlap(one, &folder))
        })
        .map(|library| library.name)
        .next();
    match overlapped {
        Some(library) => Some((BinProblem::InLibrary, Some(library))),
        None if !disk::holds(bin.folder()) => Some((BinProblem::Opening, None)),
        None if !bin.folder().is_dir() => Some((BinProblem::Unreachable, None)),
        None => None,
    }
}

/// Deletes what has waited long enough, on a server with no acquisition module
/// to do it too.
pub async fn empty(ctx: Ctx) -> Result {
    let host = Host::from(ctx);
    kroma::blocking(move || {
        if let Some(bin) = Bin::chosen(&host) {
            let cleared = bin.clear();
            info!(target: "cleanup", "{cleared} file(s) had waited long enough in the recycle bin");
        }
        Ok(())
    })
    .await
}
