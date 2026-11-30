//! Fetching the artifact a registry install takes, checked the way every one of
//! them is: over https, matched to its published checksum, and signed by the
//! key its module is pinned to.

use std::sync::Arc;

use anyhow::{anyhow, bail, Result};
use kroma_module_supervisor::Supervisor;

use super::catalog::{self, Artifact, CatalogModule, Declaration};
use super::signature;

/// An artifact that passed every check, with what its install needs.
pub(super) struct Verified {
    pub id: String,
    pub official: bool,
    pub declaration: Declaration,
    pub url: String,
    pub bytes: Vec<u8>,
    pub signer: Option<String>,
}

/// `entry`'s component, downloaded only once the transport and the checksum
/// are the ones a first install insists on, and refused when its signature does
/// not hold.
///
/// Every path that fetches module code goes through here: registry installs
/// download and run it, so requiring HTTPS and a published checksum (RFC
/// 110 `integrity`, or the legacy flat `sha256`, both normalized by
/// [`super::catalog`]) in ONE place is what stops a second caller from quietly
/// skipping either.
pub(super) async fn verified_artifact(
    sup: &Arc<Supervisor>,
    entry: &CatalogModule,
    on_progress: kroma_module_supervisor::FetchProgress<'_>,
) -> Result<Verified> {
    let artifact = catalog::pick_artifact(entry).ok_or_else(|| {
        anyhow!(
            "'{}' is {}",
            entry.id,
            super::refusal::Refusal::Native.reason()
        )
    })?;
    let sha = published_checksum(entry, artifact)?;
    let bytes = sup
        .download_artifact(&artifact.url, Some(sha), on_progress)
        .await
        .map_err(|e| anyhow!("downloading '{}' failed: {e:#}", entry.id))?;
    let pinned = sup.origin(&entry.id).signer;
    let signer = signature::accepted_signer(entry, sha, pinned.as_deref())?;
    Ok(Verified {
        id: entry.id.clone(),
        official: entry.official,
        declaration: entry.declaration.clone(),
        url: artifact.url.clone(),
        bytes,
        signer,
    })
}

fn published_checksum<'a>(entry: &CatalogModule, artifact: &'a Artifact) -> Result<&'a str> {
    if !artifact.url.starts_with("https://") {
        bail!(
            "'{}' artifact URL must be https (got '{}')",
            entry.id,
            artifact.url
        );
    }
    artifact
        .sha256
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .ok_or_else(|| {
            anyhow!(
                "'{}' has no published checksum; refusing to install",
                entry.id
            )
        })
}
