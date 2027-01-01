//! A file the project publishes with a release: where it is, and what it has to
//! hash to.

use std::path::Path;

use anyhow::{bail, Result};
use kroma_primitives::sha256_file;

use super::feed::Release;
use crate::state::SharedState;

pub(super) const OFFICIAL_DOWNLOADS: &str =
    "https://github.com/kromatv/kroma/releases/download/";

/// One file of a release. The hash is the one GitHub gives, so it also says whether
/// the file is another than the one downloaded last.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Published {
    pub url: String,
    pub sha256: String,
}

impl Published {
    /// The file `name` of the release under `tag`, or `None` while either is missing.
    pub fn find(state: &SharedState, tag: &str, name: &str) -> Result<Option<Self>> {
        let answer = super::get(super::releases(state), &format!("tags/{tag}"))?;
        if answer.status == 404 {
            return Ok(None);
        }
        let release: Release = answer.ensure_ok()?.json()?;
        let Some(file) = release.file(name) else {
            return Ok(None);
        };
        file.official(state.config.releases_url.as_deref())?;
        Ok(Some(file))
    }

    pub(super) fn official(&self, feed: Option<&str>) -> Result<()> {
        if feed.is_none() && !self.url.starts_with(OFFICIAL_DOWNLOADS) {
            bail!("The file is not hosted by the official KROMA releases.");
        }
        Ok(())
    }

    /// Writes the file to `to`, which may be another than the one published until
    /// [`Self::verify`] says so. More than `most_bytes` is an error.
    pub fn download(&self, to: &Path, most_bytes: u64) -> Result<()> {
        kroma_http::Fetch::new()
            .purpose("updates")
            .max_time(1800)
            .max_bytes(most_bytes)
            .download(&self.url, to)
            .and_then(kroma_http::Response::ensure_ok)
            .map(drop)
    }

    /// Fails unless the file at `written` is the one published.
    pub fn verify(&self, written: &Path) -> Result<()> {
        if sha256_file(written)? != self.sha256 {
            bail!("the file does not match its published checksum");
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests;
