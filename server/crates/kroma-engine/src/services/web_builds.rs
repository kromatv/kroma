//! The files of the web client's builds, kept under the data folder: a tab left
//! open on an earlier build finds there the parts it had not loaded when an
//! update replaced them.

use std::io::Result;
use std::path::{Path, PathBuf};
use std::time::Duration;

use kroma_primitives::{now_secs, short_hash};

use crate::config::Config;
use crate::infra::or_warn::OrWarn;

const BUILDS: &str = "web-builds";
const PARTIAL: &str = ".partial";
const AFTER_START: Duration = Duration::from_secs(60);
const MOST: usize = 20;
const KEPT_SECS: i64 = 7 * 24 * 60 * 60;

struct Build {
    arrived: i64,
    key: String,
    dir: PathBuf,
}

/// Keeps the files of the build `config` serves, once the start has settled, and
/// deletes those of the builds replaced more than a week ago.
pub fn spawn(config: &Config) {
    let Some(web) = config.web_dir.clone() else { return };
    let data = config.data_dir.clone();
    tokio::spawn(async move {
        tokio::time::sleep(AFTER_START).await;
        let keeping = move || kroma_perf::job("web.builds", || keep(&web, &data, now_secs()));
        let _ = tokio::task::spawn_blocking(keeping).await.map(|kept| {
            kept.or_warn("the files of this web build were not kept for the open tabs")
        });
    });
}

/// Where the file called `name` of an earlier build is, in the latest that has it.
pub fn file(data: &Path, name: &str) -> Option<PathBuf> {
    if Path::new(name).file_name()? != name {
        return None;
    }
    builds_in(&data.join(BUILDS))
        .into_iter()
        .map(|build| build.dir.join(name))
        .find(|file| file.is_file())
}

fn keep(web: &Path, data: &Path, now: i64) -> Result<()> {
    let dir = data.join(BUILDS);
    let key = short_hash(&std::fs::read_to_string(web.join("_shell.html"))?);
    let before = builds_in(&dir).into_iter().next();
    if before.as_ref().is_none_or(|build| build.key != key) {
        let partial = dir.join(PARTIAL);
        take(&web.join("assets"), &partial, before.as_ref())?;
        std::fs::rename(partial, dir.join(format!("{now:010}-{key}")))?;
    }
    for old in outlived(&builds_in(&dir), now) {
        std::fs::remove_dir_all(&old.dir)?;
    }
    Ok(())
}

fn builds_in(dir: &Path) -> Vec<Build> {
    let entries = std::fs::read_dir(dir).into_iter().flatten().flatten();
    let mut builds: Vec<Build> = entries.filter_map(|entry| build_at(entry.path())).collect();
    builds.sort_by_key(|build| std::cmp::Reverse(build.arrived));
    builds
}

fn build_at(dir: PathBuf) -> Option<Build> {
    let (arrived, key) = dir.file_name()?.to_str()?.split_once('-')?;
    let (arrived, key) = (arrived.parse().ok()?, key.to_string());
    Some(Build { arrived, key, dir })
}

fn outlived(builds: &[Build], now: i64) -> impl Iterator<Item = &Build> {
    let replaced = builds.iter().map(|newer| newer.arrived);
    let earlier = builds.iter().skip(1).zip(replaced).enumerate();
    earlier
        .filter(move |(place, (_, replaced))| *place >= MOST || replaced + KEPT_SECS < now)
        .map(|(_, (build, _))| build)
}

fn take(assets: &Path, into: &Path, before: Option<&Build>) -> Result<()> {
    if into.exists() {
        std::fs::remove_dir_all(into)?;
    }
    std::fs::create_dir_all(into)?;
    for entry in std::fs::read_dir(assets)? {
        let (file, name) = entry.map(|entry| (entry.path(), entry.file_name()))?;
        if !is_compressed(&file) {
            let same = before.map(|build| build.dir.join(&name));
            put(&file, same.as_deref(), &into.join(name))?;
        }
    }
    Ok(())
}

fn is_compressed(file: &Path) -> bool {
    file.extension().is_some_and(|kind| kind == "br" || kind == "gz")
}

/// A name holds the hash of what the file holds, so a file of the build before
/// with that name is the same one, and linked it takes no room.
fn put(file: &Path, same: Option<&Path>, to: &Path) -> Result<()> {
    let linked = same.is_some_and(|same| std::fs::hard_link(same, to).is_ok());
    if linked || std::fs::hard_link(file, to).is_ok() {
        return Ok(());
    }
    std::fs::copy(file, to).map(drop)
}

#[cfg(test)]
mod tests;
