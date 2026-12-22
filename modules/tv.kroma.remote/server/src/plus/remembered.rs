//! The licence as it was last told, kept in the module's folder: without it a
//! server asks nobody anything, and with it a page has something to show while
//! the service is out of reach.

use std::fs;
use std::path::Path;

use super::licence::Licence;

const FILE: &str = "licence.json";

pub(crate) fn read(folder: &Path) -> Option<Licence> {
    let bytes = fs::read(folder.join(FILE)).ok()?;
    serde_json::from_slice(&bytes).ok()
}

pub(crate) fn keep(folder: &Path, licence: Option<&Licence>) {
    let file = folder.join(FILE);
    let Some(licence) = licence else {
        let _ = fs::remove_file(file);
        return;
    };
    if let Ok(bytes) = serde_json::to_vec(licence) {
        let _ = fs::create_dir_all(folder);
        let _ = fs::write(file, bytes);
    }
}
