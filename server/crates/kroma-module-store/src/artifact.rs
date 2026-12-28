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
    pub registry: String,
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
    let fetch = Fetch::of(entry)?;
    let bytes = sup
        .download_artifact(fetch.url, Some(fetch.sha256), on_progress)
        .await
        .map_err(|e| anyhow!("downloading '{}' failed: {e:#}", entry.id))?;
    fetch.verified(bytes, sup.origin(&entry.id).signer.as_deref())
}

struct Fetch<'a> {
    entry: &'a CatalogModule,
    url: &'a str,
    sha256: &'a str,
}

impl<'a> Fetch<'a> {
    fn of(entry: &'a CatalogModule) -> Result<Self> {
        let artifact = catalog::pick_artifact(entry).ok_or_else(|| {
            anyhow!(
                "'{}' is {}",
                entry.id,
                super::refusal::Refusal::Native.reason()
            )
        })?;
        Ok(Self {
            entry,
            url: &artifact.url,
            sha256: published_checksum(entry, artifact)?,
        })
    }

    fn verified(self, bytes: Vec<u8>, pinned: Option<&str>) -> Result<Verified> {
        let signer = signature::accepted_signer(self.entry, pinned)?;
        Ok(Verified {
            id: self.entry.id.clone(),
            official: self.entry.official,
            registry: self.entry.registry.clone(),
            declaration: self.entry.declaration.clone(),
            url: self.url.to_string(),
            bytes,
            signer,
        })
    }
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

#[cfg(test)]
mod tests {
    use super::{verified_artifact, Fetch};
    use crate::catalog::{self, Artifact, CatalogModule};
    use crate::test_support::test_app;

    fn offered(url: &str, sha256: Option<&str>) -> CatalogModule {
        CatalogModule {
            artifacts: vec![Artifact {
                target: None,
                url: url.into(),
                size: None,
                sha256: sha256.map(str::to_string),
                signature: None,
            }],
            ..catalog::test_module("com.example.demo", "1.0.0")
        }
    }

    async fn refusal(entry: &CatalogModule) -> String {
        let t = test_app();
        let refused = verified_artifact(&t.supervisor, entry, &|_, _| {}).await;
        format!("{:#}", refused.err().unwrap())
    }

    #[tokio::test]
    async fn an_artifact_served_over_http_is_never_downloaded() {
        let entry = offered("http://x/demo.kmod", Some("ab"));

        let error = refusal(&entry).await;

        assert!(error.contains("must be https"), "{error}");
    }

    #[tokio::test]
    async fn an_artifact_with_no_published_checksum_is_never_downloaded() {
        let entry = offered("https://x/demo.kmod", Some(" "));

        let error = refusal(&entry).await;

        assert!(error.contains("no published checksum"), "{error}");
    }

    #[tokio::test]
    async fn a_module_with_no_artifact_this_server_runs_is_refused() {
        let entry = catalog::test_module("com.example.demo", "1.0.0");

        let error = refusal(&entry).await;

        assert!(error.contains("'com.example.demo' is "), "{error}");
    }

    #[tokio::test]
    async fn a_download_that_fails_names_the_module() {
        let entry = offered("https://127.0.0.1:1/demo.kmod", Some("ab"));

        let error = refusal(&entry).await;

        assert!(error.starts_with("downloading 'com.example.demo' failed"), "{error}");
    }

    #[tokio::test]
    async fn an_artifact_that_matches_its_checksum_is_handed_over_as_it_was_served() {
        let t = test_app();
        let registry = kroma_testing::TlsDevice::serving(1);
        t.supervisor.trust(&registry.certificate);
        let sum = "2689367b205c16ce32ed4200942b8b8b1e262dfc70d9bc9fbc77c49699a4f1df";
        let entry = offered(&registry.url, Some(sum));

        let verified = verified_artifact(&t.supervisor, &entry, &|_, _| {}).await.unwrap();

        assert_eq!((verified.url, verified.bytes), (registry.url, b"ok".to_vec()));
    }

    #[test]
    fn an_unsigned_artifact_of_a_module_pinned_to_no_key_verifies_with_no_signer() {
        let entry = offered("https://x/demo.kmod", Some("ab"));

        let verified = Fetch::of(&entry).unwrap().verified(vec![1, 2], None).unwrap();

        assert_eq!(
            (verified.url.as_str(), verified.bytes, verified.signer),
            ("https://x/demo.kmod", vec![1, 2], None)
        );
    }

    #[test]
    fn an_unsigned_artifact_of_a_pinned_module_is_refused() {
        let entry = offered("https://x/demo.kmod", Some("ab"));

        let refused = Fetch::of(&entry).unwrap().verified(vec![1], Some("ed25519-key"));

        assert!(refused.is_err());
    }
}
