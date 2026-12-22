//! The path a file takes in the library its title belongs to.

use std::path::{Path, PathBuf};

use anyhow::Result;

use kroma::host::HostStorage;
use kroma_naming::{NameContext, NamingTemplates};

use super::library::{root_of, target_library};
use super::naming::ImportMeta;
use super::series_home::SeriesHome;
use crate::points::torrents::DownloadRow;

pub(super) struct Shelf {
    pub(super) library: String,
    root: PathBuf,
    templates: NamingTemplates,
    home: Option<SeriesHome>,
}

impl Shelf {
    pub(super) fn open<S: HostStorage>(
        state: &S,
        row: &DownloadRow,
        meta: &ImportMeta,
    ) -> Result<Self> {
        let library = target_library(state, meta.kind)?;
        let root = root_of(&library)?;
        let home = match row.kind.as_str() {
            "movie" => None,
            _ => SeriesHome::find(state, meta.tmdb_id, &library)?,
        };
        Ok(Self {
            library: library.id,
            root,
            templates: NamingTemplates::read(|key, default| state.setting_str(key, default)),
            home,
        })
    }

    pub(super) fn film_path(&self, ctx: &NameContext, src: &Path) -> PathBuf {
        self.root
            .join(self.templates.movie_rel_path(ctx, ext_of(src)))
    }

    pub(super) fn episode_path(&self, ctx: &NameContext, src: &Path) -> PathBuf {
        let ext = ext_of(src);
        self.home
            .as_ref()
            .zip(ctx.season)
            .and_then(|(home, season)| {
                home.place(&self.templates.episode_path_in_series(ctx, ext), season)
            })
            .unwrap_or_else(|| self.root.join(self.templates.episode_rel_path(ctx, ext)))
    }
}

pub(super) fn ext_of(path: &Path) -> &str {
    path.extension()
        .and_then(std::ffi::OsStr::to_str)
        .unwrap_or("mkv")
}
