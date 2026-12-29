//! The Synology package's own updater: the reviewed `.spk`, verified and
//! unpacked beside the package for its service script to start.

use std::fs::File;
use std::io::{BufReader, Read};
use std::path::{Path, PathBuf};
use std::time::Duration;

use anyhow::{bail, Context, Result};
use sha2::{Digest, Sha256};

use super::install::{idle_for, save_operation, Operation};
use crate::config::Install;
use crate::state::SharedState;

const PROGRAM: &str = "bin/kroma-server";
const MAX_PACKAGE_BYTES: u64 = 2 * 1024 * 1024 * 1024;
const OFFICIAL_DOWNLOADS: &str = "https://github.com/kromatv/kroma/releases/download/";
const BETWEEN_TRIES: [Duration; 2] = [Duration::from_secs(20), Duration::from_secs(180)];

pub(super) fn ready(state: &SharedState) -> bool {
    state.config.install == Install::Synology
        && state
            .config
            .self_update_dir
            .as_deref()
            .is_some_and(Path::is_dir)
}

pub(super) fn start(state: &SharedState, op: &mut Operation) -> Result<()> {
    op.phase = "preparing".into();
    save_operation(state, op)?;
    let state = state.clone();
    let mut op = op.clone();
    std::thread::Builder::new()
        .name("server-update".into())
        .spawn(move || {
            if let Err(error) = apply(&state, &mut op) {
                tracing::warn!(error = %format_args!("{error:#}"), "the server update failed");
                op.phase = "failed".into();
                op.message = Some(format!("The update could not be installed: {error}"));
                let _ = save_operation(&state, &op);
            }
        })?;
    Ok(())
}

fn apply(state: &SharedState, op: &mut Operation) -> Result<()> {
    let dir = state
        .config
        .self_update_dir
        .as_deref()
        .context("The package has no folder for new builds.")?;
    let payload = dir.join(op.target.build.to_string());
    if !is_payload(&payload) {
        prepare(state, op, &payload)?;
    }
    keep_in_memory(&payload.join(PROGRAM))?;
    if !idle_for(state, op) {
        op.phase = "deferred".into();
        return save_operation(state, op);
    }
    super::trial::hand_over(state, dir, &op.target);
    op.phase = "restarting".into();
    save_operation(state, op)?;
    super::restart::request();
    Ok(())
}

fn prepare(state: &SharedState, op: &mut Operation, payload: &Path) -> Result<()> {
    let package = super::package_of(state, &op.target)?;
    official(state.config.releases_url.as_deref(), &package.url)?;
    let spk = payload.with_extension("spk.partial");
    download(&package.url, &spk, &BETWEEN_TRIES)?;
    let unpacked = verify(&spk, &package.sha256).and_then(|()| {
        op.phase = "installing".into();
        save_operation(state, op)?;
        unpack(&spk, &payload.with_extension("partial"))
    });
    let _ = std::fs::remove_file(&spk);
    std::fs::rename(unpacked?, payload)?;
    Ok(())
}

fn keep_in_memory(program: &Path) -> Result<()> {
    std::io::copy(&mut File::open(program)?, &mut std::io::sink())?;
    Ok(())
}

fn official(feed: Option<&str>, url: &str) -> Result<()> {
    if feed.is_none() && !url.starts_with(OFFICIAL_DOWNLOADS) {
        bail!("The package is not hosted by the official KROMA releases.");
    }
    Ok(())
}

fn is_payload(dir: &Path) -> bool {
    dir.join(PROGRAM).is_file() && dir.join("web/_shell.html").is_file()
}

fn download(url: &str, to: &Path, pauses: &[Duration]) -> Result<()> {
    for pause in pauses {
        let Err(error) = fetch(url, to) else {
            return Ok(());
        };
        tracing::info!(error = %format_args!("{error:#}"), "a server update is downloaded again");
        std::thread::sleep(*pause);
    }
    fetch(url, to)
        .inspect_err(|_| drop(std::fs::remove_file(to)))
        .context("the download failed")
}

fn fetch(url: &str, to: &Path) -> Result<()> {
    kroma_http::Fetch::new()
        .purpose("updates")
        .max_time(1800)
        .max_bytes(MAX_PACKAGE_BYTES)
        .download(url, to)
        .and_then(kroma_http::Response::ensure_ok)
        .map(drop)
}

fn verify(spk: &Path, sha256: &str) -> Result<()> {
    let mut hasher = Sha256::new();
    std::io::copy(&mut File::open(spk)?, &mut hasher)?;
    if hex::encode(hasher.finalize()) != sha256 {
        bail!("the package does not match its published checksum");
    }
    Ok(())
}

fn unpack(spk: &Path, into: &Path) -> Result<PathBuf> {
    if into.exists() {
        std::fs::remove_dir_all(into)?;
    }
    std::fs::create_dir_all(into)?;
    let mut package = tar::Archive::new(File::open(spk)?);
    for entry in package.entries()? {
        let entry = entry?;
        if entry.path()? == Path::new("package.tgz") {
            return unpack_payload(entry, into);
        }
    }
    bail!("the package carries no payload")
}

fn unpack_payload(packed: impl Read, into: &Path) -> Result<PathBuf> {
    let payload = lzma_rust2::XzReader::new(BufReader::new(packed), false);
    tar::Archive::new(payload).unpack(into)?;
    if !is_payload(into) {
        bail!("the package payload has no server or no web app");
    }
    Ok(into.to_path_buf())
}

#[cfg(test)]
mod tests;
