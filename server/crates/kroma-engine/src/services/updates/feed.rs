use std::cmp::Ordering;
use std::fmt;

use serde::{Deserialize, Serialize};

use super::{Channel, Published, Target};

#[derive(Debug, Deserialize)]
pub(super) struct Release {
    tag_name: String,
    html_url: String,
    published_at: Option<String>,
    #[serde(default)]
    draft: bool,
    #[serde(default)]
    prerelease: bool,
    #[serde(default)]
    assets: Vec<Asset>,
}

#[derive(Debug, Deserialize)]
struct Asset {
    name: String,
    created_at: Option<String>,
    browser_download_url: Option<String>,
    digest: Option<String>,
}

/// The newest build a channel offers: its version, the CI build number its
/// server package carries, and where to read about it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Latest {
    pub version: String,
    pub build: Option<u64>,
    pub url: String,
    pub published_at: Option<String>,
}

impl fmt::Display for Latest {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(&self.version)?;
        if let Some(build) = self.build {
            write!(f, " build {build}")?;
        }
        Ok(())
    }
}

impl Release {
    pub(super) fn file(&self, name: &str) -> Option<Published> {
        let asset = self.assets.iter().find(|asset| asset.name == name)?;
        Some(Published {
            url: asset.browser_download_url.clone()?,
            sha256: sha256_of(asset)?.to_owned(),
        })
    }
}

pub(super) fn stable(release: Release) -> Option<Latest> {
    let version = release.tag_name.strip_prefix('v')?.to_owned();
    semver::Version::parse(&version).ok()?;
    let build = release
        .assets
        .iter()
        .filter_map(|asset| server_package(&asset.name))
        .filter(|(packaged, _, _)| *packaged == version)
        .map(|(_, build, _)| build)
        .max();
    Some(Latest {
        version,
        build,
        url: release.html_url,
        published_at: release.published_at,
    })
}

pub(super) fn canary(release: Release, arch: &str) -> Option<Latest> {
    let url = release.html_url;
    release
        .assets
        .into_iter()
        .filter_map(|asset| {
            let (version, build, packaged) = server_package(&asset.name)?;
            if packaged != arch {
                return None;
            }
            Some(Latest {
                version,
                build: Some(build),
                url: url.clone(),
                published_at: asset.created_at,
            })
        })
        .max_by_key(|latest| latest.build)
}

pub(super) fn ships(release: Release, version: &str, build: u64) -> bool {
    if release.draft || release.prerelease {
        return false;
    }
    stable(release).is_some_and(|latest| latest.version == version && latest.build == Some(build))
}

pub(super) fn package(release: &Release, target: &Target, arch: &str) -> Option<Published> {
    if release.draft || target.channel == Channel::Stable && release.prerelease {
        return None;
    }
    release.file(&format!("kroma-{}.{}-{arch}.spk", target.version, target.build))
}

fn sha256_of(asset: &Asset) -> Option<&str> {
    let sha256 = asset.digest.as_deref()?.strip_prefix("sha256:")?;
    let is_lower_hex = |byte| matches!(byte, b'0'..=b'9' | b'a'..=b'f');
    (sha256.len() == 64 && sha256.bytes().all(is_lower_hex)).then_some(sha256)
}

fn server_package(name: &str) -> Option<(String, u64, &str)> {
    let stem = name.strip_prefix("kroma-")?.strip_suffix(".spk")?;
    let (versioned, arch) = stem.rsplit_once('-')?;
    let (version, build) = versioned.rsplit_once('.')?;
    semver::Version::parse(version).ok()?;
    Some((version.to_owned(), build.parse().ok()?, arch))
}

fn order(latest: &Latest, version: &str, build: u64) -> Option<Ordering> {
    let theirs = semver::Version::parse(&latest.version).ok()?;
    let ours = semver::Version::parse(version).ok()?;
    let by_build = latest
        .build
        .filter(|_| build > 0)
        .map(|theirs| theirs.cmp(&build));
    Some(theirs.cmp(&ours).then(by_build.unwrap_or(Ordering::Equal)))
}

/// Whether `latest` is newer than the running `version` built as `build`:
/// by version first, then, for the same version, by CI build number, so an
/// earlier build of a version hears that a later one shipped. A local build
/// (number 0) is only ever behind a higher version.
pub fn is_newer(latest: &Latest, version: &str, build: u64) -> bool {
    order(latest, version, build) == Some(Ordering::Greater)
}
