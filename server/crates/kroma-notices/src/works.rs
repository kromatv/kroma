use std::fs;
use std::path::Path;

use serde::Deserialize;

use crate::{Notice, Package};

/// The file one of our crates keeps beside its manifest when it holds
/// something others made: each work, and the file its license text is in.
pub const FILE: &str = "third-party.json";

#[derive(Deserialize)]
struct Work {
    name: String,
    version: String,
    license: String,
    source: String,
    notice: String,
}

impl Work {
    fn told_in(self, dir: &Path) -> Notice {
        let text = fs::read_to_string(dir.join(&self.notice)).unwrap_or_default();
        let text = text.trim();
        Notice {
            name: self.name,
            version: self.version,
            license: Some(self.license),
            source: Some(self.source),
            texts: (!text.is_empty()).then(|| text.to_owned()).into_iter().collect(),
        }
    }
}

/// The notices of what `pkg`, a crate of this workspace, holds of others, or
/// `None` when it names them in a way that cannot be read.
pub fn held_by(pkg: &Package) -> Option<Vec<Notice>> {
    let dir = pkg.manifest_path.parent().unwrap_or(&pkg.manifest_path);
    let Ok(told) = fs::read_to_string(dir.join(FILE)) else {
        return Some(Vec::new());
    };
    let works: Vec<Work> = serde_json::from_str(&told).ok()?;
    Some(works.into_iter().map(|work| work.told_in(dir)).collect())
}
