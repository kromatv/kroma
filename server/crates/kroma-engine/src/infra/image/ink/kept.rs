//! What a logo came to on a page, in a file beside it. A change to how a logo is
//! drawn takes a new `EDITION`: what an earlier one left is not read again.

use std::path::{Path, PathBuf};

use kroma_media::tmp_file::publish;

use super::Ground;
use crate::infra::image::images_dir;
use crate::infra::image::pack::{put_beside_others, read_picture};

const EDITION: u32 = 1;

pub(super) const AS_IT_IS: &[u8] = b"as it is";

pub(super) struct Kept<'a> {
    data_dir: &'a Path,
    file: PathBuf,
}

impl<'a> Kept<'a> {
    pub fn of(data_dir: &'a Path, name: &str, ground: Ground) -> Self {
        let page = match ground {
            Ground::Dark => "dark",
            Ground::Light => "light",
        };
        let file = images_dir(data_dir).join(format!("{name}.{page}{EDITION}"));
        Self { data_dir, file }
    }

    pub fn read(&self) -> Option<Vec<u8>> {
        let kept = read_picture(self.data_dir, &self.file).ok()?;
        (!kept.is_empty()).then_some(kept)
    }

    pub fn write(&self, drawn: &[u8]) {
        if publish(&self.file, |tmp| std::fs::write(tmp, drawn).is_ok()) {
            put_beside_others(self.data_dir, &self.file);
        }
    }
}
