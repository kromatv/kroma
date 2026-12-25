use std::io;
use std::path::{Path, PathBuf};

use kroma::primitives::folders;
use kroma_recycle::put_back;

use super::ledger::Waiting;
use crate::disk;

/// Why a title cannot go back where it was.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Stuck {
    OutOfReach,
    Gone,
    Taken,
}

/// Where the files of a removed title are now.
#[derive(Debug, PartialEq, Eq)]
pub enum Place {
    Bin,
    /// In this folder, the bin of the day they left, which cannot be read now.
    OutOfReach(PathBuf),
    Nowhere,
}

pub fn place_of(files: &[Waiting]) -> Place {
    let bin = files.first().and_then(|file| file.bin.parent()?.parent());
    match bin {
        Some(bin) if !disk::reaches(bin) => Place::OutOfReach(bin.to_path_buf()),
        Some(_) if files.iter().all(|file| file.bin.exists()) => Place::Bin,
        _ => Place::Nowhere,
    }
}

/// Which of `files` still have to go back, unless one of them cannot: it left
/// the bin, or another file took its place.
pub fn still_away(files: &[Waiting]) -> Result<Vec<&Waiting>, Stuck> {
    if let Place::OutOfReach(_) = place_of(files) {
        return Err(Stuck::OutOfReach);
    }
    let mut away = Vec::new();
    for file in files {
        match (file.bin.exists(), file.home.exists()) {
            (true, false) => away.push(file),
            (false, true) => {}
            (true, true) => return Err(Stuck::Taken),
            (false, false) => return Err(Stuck::Gone),
        }
    }
    Ok(away)
}

/// Moves every file back, or none: one that fails takes the others back to the
/// bin.
pub fn return_all(files: &[&Waiting]) -> io::Result<()> {
    for (done, file) in files.iter().enumerate() {
        let Err(why) = put_back(&file.bin, &file.home) else {
            continue;
        };
        for returned in &files[..done] {
            put_back(&returned.home, &returned.bin)?;
        }
        return Err(why);
    }
    Ok(())
}

/// Removes the folders `file` left empty, up to the folder of its library,
/// which always stays.
pub fn tidy(file: &Path, libraries: &[String]) {
    let below_a_library = |folder: &Path| {
        let folder = folder.to_string_lossy();
        libraries
            .iter()
            .any(|root| folders::holds(root, &folder) && !folders::holds(&folder, root))
    };
    let mut folder = file.parent().map(PathBuf::from);
    while let Some(left) = folder.filter(|left| below_a_library(left)) {
        if std::fs::remove_dir(&left).is_err() {
            return;
        }
        folder = left.parent().map(PathBuf::from);
    }
}
