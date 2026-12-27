//! Which registries the server reads, in precedence order, and why it passes
//! over the others.

use std::collections::HashSet;

use kroma_engine::state::SharedState;
use serde::Deserialize;
use serde_json::Value;

use crate::signature::Signing;

// Bounds on operator input: each accepted entry becomes an outbound request.
pub(super) const MAX_EXTRA_REGISTRIES: usize = 16;
pub(super) const MAX_NAME_LEN: usize = 64;
pub(super) const MAX_URL_LEN: usize = 512;

pub const OFFICIAL_NAME: &str = "Official";
const KROMA_SITE: &str = "https://modules.kroma.tv";
const COMMUNITY_NAME: &str = "Community";
pub(super) const COMMUNITY_URL: &str = "https://modules.kroma.tv/community/registry.json";
pub(super) const ALREADY_LISTED: &str = "not consulted: already listed";

/// One registry after normalization, with the reason it will not be consulted
/// when there is one. Fetching and the admin editor read the same list, so the
/// rows on screen can never disagree with what was actually fetched.
pub struct Registry {
    pub name: String,
    pub url: String,
    pub official: bool,
    pub community: bool,
    pub enabled: bool,
    pub signer: Option<String>,
    pub skipped: Option<&'static str>,
}

impl Registry {
    pub(super) fn signing(&self) -> Signing {
        match &self.signer {
            Some(key) => Signing::By(key.clone()),
            None if self.official && served_by_kroma(&self.url) => Signing::Kroma,
            None => Signing::at(&self.url),
        }
    }
}

fn served_by_kroma(url: &str) -> bool {
    url.strip_prefix(KROMA_SITE)
        .is_some_and(|path| path.is_empty() || path.starts_with('/'))
}

#[derive(Deserialize)]
pub struct StoredRegistry {
    #[serde(default)]
    pub name: String,
    #[serde(default)]
    pub url: String,
    #[serde(default = "enabled_default")]
    pub enabled: bool,
    /// The one key its modules must be signed by, when they were as it was added.
    #[serde(default)]
    pub signer: Option<String>,
}

fn enabled_default() -> bool {
    true
}

/// The list exactly as saved, including disabled and malformed entries. The
/// admin editor needs all of them; only the vetted ones are fetched.
///
/// Parsed per element: one unreadable entry must not take the rest of the list
/// with it, or a single bad row would blank the editor and the next save would
/// then persist that truncation.
pub fn stored(state: &SharedState) -> Vec<StoredRegistry> {
    let Value::Array(entries) = state.settings.get("moduleRegistries") else {
        return Vec::new();
    };
    entries
        .into_iter()
        .map(|entry| {
            serde_json::from_value(entry).unwrap_or(StoredRegistry {
                name: String::new(),
                url: String::new(),
                enabled: false,
                signer: None,
            })
        })
        .collect()
}

/// Every registry in precedence order: the official slot, the community slot,
/// then each stored entry normalized and vetted.
///
/// `moduleRegistryUrl` says WHERE the official catalog lives, so an operator who
/// pointed the Store at their own keeps exactly that one rather than gaining the
/// built-in catalog back underneath it. An extra must be https: its catalog names
/// the artifact URL *and* the checksum that vouches for it, so fetching it in
/// cleartext hands an on-path attacker both halves. The official slot keeps its
/// tolerance for any scheme — it is one deliberate override, and the test harness
/// points it at a loopback server.
pub fn considered(
    official_url: String,
    community: bool,
    stored: Vec<StoredRegistry>,
) -> Vec<Registry> {
    let mut admission = Admission {
        seen: [official_url.trim().to_string()].into_iter().collect(),
        accepted: 0,
    };
    let official = Registry {
        name: OFFICIAL_NAME.to_string(),
        url: official_url,
        official: true,
        community: false,
        enabled: true,
        signer: None,
        skipped: None,
    };
    let community = community_slot(community, &mut admission.seen);
    [official, community]
        .into_iter()
        .chain(stored.into_iter().map(|entry| added(entry, &mut admission)))
        .collect()
}

struct Admission {
    seen: HashSet<String>,
    accepted: usize,
}

impl Admission {
    fn refusal(&mut self, url: &str) -> Option<&'static str> {
        if url.len() > MAX_URL_LEN {
            return Some("not consulted: the URL is too long");
        }
        if !url.starts_with("https://") {
            return Some("not consulted: a registry URL must be https");
        }
        if !self.seen.insert(url.to_string()) {
            return Some(ALREADY_LISTED);
        }
        if self.accepted >= MAX_EXTRA_REGISTRIES {
            return Some("not consulted: past the registry limit");
        }
        self.accepted += 1;
        None
    }
}

fn community_slot(enabled: bool, seen: &mut HashSet<String>) -> Registry {
    let skipped = if !enabled {
        Some("disabled")
    } else if !seen.insert(COMMUNITY_URL.to_string()) {
        Some(ALREADY_LISTED)
    } else {
        None
    };
    Registry {
        name: COMMUNITY_NAME.to_string(),
        url: COMMUNITY_URL.to_string(),
        official: false,
        community: true,
        enabled,
        signer: None,
        skipped,
    }
}

fn added(entry: StoredRegistry, admission: &mut Admission) -> Registry {
    let url = entry.url.trim().to_string();
    let name: String = entry.name.trim().chars().take(MAX_NAME_LEN).collect();
    let name = if name.is_empty() { url.clone() } else { name };
    let skipped = if entry.enabled {
        admission.refusal(&url)
    } else {
        Some("disabled")
    };
    Registry {
        name,
        url,
        official: false,
        community: false,
        enabled: entry.enabled,
        signer: entry.signer.filter(|key| !key.trim().is_empty()),
        skipped,
    }
}
