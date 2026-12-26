//! The registry list: one pinned official catalog, the community catalog when
//! the operator turns it on, plus any the operator added.
//!
//! Official is always first and always wins an id clash, so a third-party
//! registry cannot shadow an official module with its own build. Everything a
//! registry offers is still gated at install time by the https + published
//! sha256 checks in [`super::install`] — a registry is a *list*, not a trust
//! grant.

use std::collections::HashSet;
use std::sync::Arc;

use kroma_module_supervisor::{Age, Supervisor};
use serde::Deserialize;
use serde_json::{json, Value};

use super::catalog::{self, CatalogModule, Registries};
use kroma_engine::state::SharedState;

// Bounds on operator input: each accepted entry becomes an outbound request.
const MAX_EXTRA_REGISTRIES: usize = 16;
const MAX_NAME_LEN: usize = 64;
const MAX_URL_LEN: usize = 512;

pub const OFFICIAL_NAME: &str = "Official";
const COMMUNITY_NAME: &str = "Community";
const COMMUNITY_URL: &str = "https://modules.kroma.tv/community/registry.json";
const COMMUNITY_SETTING: &str = "moduleCommunityRegistry";
const ALREADY_LISTED: &str = "not consulted: already listed";

/// One registry after normalization, with the reason it will not be consulted
/// when there is one. Fetching and the admin editor read the same list, so the
/// rows on screen can never disagree with what was actually fetched.
pub struct Registry {
    pub name: String,
    pub url: String,
    pub official: bool,
    pub community: bool,
    pub enabled: bool,
    pub skipped: Option<&'static str>,
}

/// One registry's fetch outcome. A failure is per-registry: the others still
/// produce a catalog, so one unreachable host cannot blank the Store.
pub struct Fetched {
    pub registry: Registry,
    pub modules: Vec<CatalogModule>,
    pub error: Option<String>,
    pub shadowed: Vec<String>,
    /// What this registry's descriptor offers a server's guided setup.
    pub setup: Vec<String>,
}

#[derive(Deserialize)]
pub struct StoredRegistry {
    #[serde(default)]
    pub name: String,
    #[serde(default)]
    pub url: String,
    #[serde(default = "enabled_default")]
    pub enabled: bool,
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
        skipped,
    }
}

// `claimed` carries precedence across the walk: whoever inserts an id first
// keeps it.
fn merge_one(
    registry: Registry,
    mut modules: Vec<CatalogModule>,
    error: Option<String>,
    claimed: &mut HashSet<String>,
) -> Fetched {
    let official = registry.official;
    let mut shadowed = Vec::new();
    modules.retain_mut(|m| {
        m.official = official;
        m.registry.clone_from(&registry.url);
        if claimed.insert(m.id.clone()) {
            return true;
        }
        shadowed.push(m.id.clone());
        false
    });
    Fetched {
        registry,
        modules,
        error,
        shadowed,
        setup: Vec::new(),
    }
}

/// Fetch every registry and resolve id clashes in precedence order. Skipped rows
/// come back too, carrying their reason, so one pass produces both the merged
/// catalog and every row the editor shows.
///
/// Sequential: each fetch is bounded by the supervisor's catalog timeout, so this
/// costs a round trip per consulted registry rather than an unbounded stall.
pub async fn fetch_all(state: &SharedState, registries: Registries<'_>) -> Vec<Fetched> {
    let mut claimed: HashSet<String> = HashSet::new();
    let mut out = Vec::new();
    for registry in considered(
        catalog::registry_url(state),
        community_on(state),
        stored(state),
    ) {
        if registry.skipped.is_some() {
            out.push(Fetched {
                registry,
                modules: Vec::new(),
                error: None,
                shadowed: Vec::new(),
                setup: Vec::new(),
            });
            continue;
        }
        let (listing, error) = match catalog::fetch(registries, &registry.url).await {
            Ok(listing) => (listing, None),
            Err(e) => (catalog::Listing::default(), Some(format!("{e:#}"))),
        };
        let mut fetched = merge_one(registry, listing.modules, error, &mut claimed);
        fetched.setup = listing.setup;
        out.push(fetched);
    }
    out
}

/// Reads again, behind an answer drawn from what was kept, every registry that
/// was read a while ago, and tells the open consoles when one of them changed.
pub fn read_again_behind(state: &SharedState, sup: &Arc<Supervisor>) {
    let (state, sup) = (state.clone(), sup.clone());
    tokio::spawn(async move {
        if sup.read_catalogs_again().await {
            state.events.publish_value(json!({ "type": "store.updated" }));
        }
    });
}

fn community_on(state: &SharedState) -> bool {
    state.settings.get_bool(COMMUNITY_SETTING)
}

/// The merged catalog for install and update resolution.
///
/// A failed OFFICIAL fetch is an error, not an empty list: official claims its
/// ids first, so treating an outage as "official offers nothing" would let a
/// third-party registry supply a first-party id — and auto-update would then
/// install it unattended. An extra registry failing is tolerated and logged.
pub async fn fetch_merged(
    state: &SharedState,
    sup: &Supervisor,
) -> anyhow::Result<Vec<CatalogModule>> {
    let fetched = fetch_all(state, Registries::new(sup, Age::Fresh)).await;
    for f in &fetched {
        let Some(error) = &f.error else { continue };
        if f.registry.official {
            anyhow::bail!("registry {} is unreachable: {error}", f.registry.url);
        }
        tracing::warn!(registry = %f.registry.url, %error, "module registry unreachable; skipped");
    }
    Ok(fetched.into_iter().flat_map(|f| f.modules).collect())
}

/// What the official registry offers a server's guided setup, in its order: the
/// modules it serves itself and nothing else. An added registry offers nothing.
pub fn setup_offer(fetched: &[Fetched]) -> Vec<String> {
    let Some(official) = fetched.iter().find(|f| f.registry.official) else { return Vec::new() };
    official
        .setup
        .iter()
        .filter(|id| official.modules.iter().any(|m| &m.id == *id))
        .cloned()
        .collect()
}

/// Every registry row the admin editor shows, straight off the one pass that
/// fetched them — disabled and malformed entries included, each carrying the
/// reason it was skipped, so the editor can display and fix them.
pub fn status(fetched: &[Fetched]) -> Value {
    let rows: Vec<Value> = fetched
        .iter()
        .map(|f| {
            json!({
                "name": f.registry.name,
                "url": f.registry.url,
                "official": f.registry.official,
                "community": f.registry.community,
                "enabled": f.registry.enabled,
                "skipped": f.registry.skipped,
                "error": f.error,
                "moduleCount": f.modules.len(),
                "shadowed": f.shadowed,
            })
        })
        .collect();
    Value::Array(rows)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn reg(name: &str, url: &str, official: bool) -> Registry {
        Registry {
            name: name.into(),
            url: url.into(),
            official,
            community: false,
            enabled: true,
            skipped: None,
        }
    }

    fn module(id: &str, version: &str) -> CatalogModule {
        catalog::test_module(id, version)
    }

    fn merge(input: Vec<(Registry, Vec<CatalogModule>)>) -> Vec<Fetched> {
        let mut claimed: HashSet<String> = HashSet::new();
        input
            .into_iter()
            .map(|(registry, modules)| merge_one(registry, modules, None, &mut claimed))
            .collect()
    }

    #[test]
    fn official_wins_an_id_declared_by_a_later_registry() {
        let merged = merge(vec![
            (
                reg(OFFICIAL_NAME, "https://o", true),
                vec![module("tv.kroma.a", "1.0.0")],
            ),
            (
                reg("Third party", "https://x", false),
                vec![module("tv.kroma.a", "9.9.9"), module("tv.x.b", "0.1.0")],
            ),
        ]);
        assert_eq!(merged[0].modules.len(), 1);
        assert_eq!(merged[0].modules[0].version, "1.0.0");
        assert_eq!(merged[1].shadowed, vec!["tv.kroma.a"]);
        assert_eq!(merged[1].modules.len(), 1);
        assert_eq!(merged[1].modules[0].id, "tv.x.b");
    }

    #[test]
    fn every_row_says_whether_its_registry_is_the_official_one() {
        let merged = merge(vec![
            (
                reg(OFFICIAL_NAME, "https://o", true),
                vec![module("tv.kroma.a", "1.0.0")],
            ),
            (
                reg("Third party", "https://x", false),
                vec![module("tv.x.b", "0.1.0")],
            ),
        ]);

        assert!(merged[0].modules[0].official);
        assert!(!merged[1].modules[0].official);
    }

    fn stored_entry(name: &str, url: &str, enabled: bool) -> StoredRegistry {
        StoredRegistry {
            name: name.into(),
            url: url.into(),
            enabled,
        }
    }

    #[test]
    fn every_rejected_entry_is_kept_with_the_reason_it_was_skipped() {
        let out = considered(
            "https://official".into(),
            false,
            vec![
                stored_entry("Cleartext", "http://insecure/modules.json", true),
                stored_entry("Disabled", "https://off/modules.json", false),
                stored_entry("Good", " https://good/modules.json ", true),
                stored_entry("Dupe", "https://good/modules.json", true),
                stored_entry("Same as official", "https://official", true),
                stored_entry("", "https://unnamed/modules.json", true),
            ],
        );
        assert!(out[0].official, "official is first, so it claims ids first");
        assert!(out[0].skipped.is_none());
        let extras = &out[2..];
        assert_eq!(extras.len(), 6);
        let skipped: Vec<bool> = extras.iter().map(|c| c.skipped.is_some()).collect();
        assert_eq!(skipped, vec![true, true, false, true, true, false]);
        assert_eq!(extras[2].url, "https://good/modules.json", "url is trimmed");
        assert_eq!(
            extras[5].name, "https://unnamed/modules.json",
            "empty name falls back to url"
        );
    }

    #[test]
    fn the_extra_registry_count_is_capped() {
        let many = (0..MAX_EXTRA_REGISTRIES + 5)
            .map(|i| stored_entry("r", &format!("https://r{i}/modules.json"), true))
            .collect();
        let out = considered("https://official".into(), false, many);
        let extras = &out[2..];
        assert_eq!(
            extras.iter().filter(|c| c.skipped.is_none()).count(),
            MAX_EXTRA_REGISTRIES
        );
        assert_eq!(
            extras.len(),
            MAX_EXTRA_REGISTRIES + 5,
            "over-cap entries are still listed"
        );
    }

    #[test]
    fn a_long_name_is_truncated_once_for_both_the_fetch_and_the_editor() {
        let out = considered(
            "https://official".into(),
            false,
            vec![stored_entry(&"x".repeat(200), "https://a", true)],
        );
        assert_eq!(out[2].name.chars().count(), MAX_NAME_LEN);
    }

    #[test]
    fn an_over_long_url_is_listed_with_its_reason_rather_than_fetched() {
        let long = format!("https://x/{}", "y".repeat(MAX_URL_LEN));
        let out = considered(
            "https://official".into(),
            false,
            vec![stored_entry("Long", &long, true)],
        );
        assert_eq!(out[2].skipped, Some("not consulted: the URL is too long"));
    }

    #[test]
    fn the_community_registry_comes_after_the_official_one_and_before_the_added_ones() {
        let added = vec![stored_entry("Mine", "https://mine/registry.json", true)];

        let out = considered("https://official".into(), true, added);

        let urls: Vec<&str> = out.iter().map(|r| r.url.as_str()).collect();
        assert_eq!(
            urls,
            [
                "https://official",
                COMMUNITY_URL,
                "https://mine/registry.json"
            ]
        );
        assert!(out[1].community && !out[1].official);
        assert_eq!(out[1].name, "Community");
        assert!(out[1].skipped.is_none());
    }

    #[test]
    fn the_community_registry_an_operator_made_the_official_one_is_read_once() {
        let out = considered(COMMUNITY_URL.into(), true, Vec::new());

        assert!(out[0].skipped.is_none());
        assert_eq!(out[1].skipped, Some(ALREADY_LISTED));
    }

    #[tokio::test]
    async fn the_catalog_names_the_version_installed_and_an_update_that_waits() {
        let t = crate::test_support::test_app();
        crate::test_support::installed_module(&t, "tv.kroma.torrents", "");
        let added = reg("Third party", "https://x", false);
        let fetched = merge(vec![(added, vec![crate::test_support::offered("2.0.0")])]);

        let answer = catalog::enriched(&t.state, &t.supervisor, &fetched);

        let row = &answer["modules"][0];
        assert_eq!(row["installedVersion"], json!("1.0.0"));
        assert_eq!(row["updateAvailable"], json!(true));
        assert_eq!(row["widensPermissions"], json!(true));
        assert_eq!(answer["setup"], json!([]));
    }

    #[test]
    fn the_community_registry_turned_off_is_listed_as_disabled() {
        let out = considered("https://official".into(), false, Vec::new());

        assert!(out[1].community);
        assert!(!out[1].enabled);
        assert_eq!(out[1].skipped, Some("disabled"));
    }

    #[test]
    fn an_added_registry_at_the_community_url_is_already_listed_once_community_is_on() {
        let added = vec![stored_entry("Copy", COMMUNITY_URL, true)];

        let out = considered("https://official".into(), true, added);

        assert_eq!(out[2].skipped, Some(ALREADY_LISTED));
    }

    #[test]
    fn an_added_registry_at_the_community_url_is_consulted_while_community_is_off() {
        let added = vec![stored_entry("Copy", COMMUNITY_URL, true)];

        let out = considered("https://official".into(), false, added);

        assert!(out[2].skipped.is_none());
        assert!(!out[2].community);
    }

    #[tokio::test]
    async fn the_community_registry_is_off_until_the_operator_turns_it_on() {
        let t = crate::test_support::test_app();

        let on = community_on(&t.state);

        assert!(!on);
    }

    #[tokio::test]
    async fn the_community_registry_is_consulted_once_its_setting_is_on() {
        let t = crate::test_support::test_app();
        crate::test_support::store_settings(&t, &[(COMMUNITY_SETTING, json!(true))]);

        let on = community_on(&t.state);

        assert!(on);
    }

    #[tokio::test]
    async fn one_unreadable_saved_entry_does_not_take_the_rest_of_the_list_with_it() {
        let t = crate::test_support::test_app();
        t.state.settings.set_patch(
            &t.state.db,
            [(
                "moduleRegistries".to_string(),
                json!([
                    { "name": "Kept", "url": "https://a/modules.json" },
                    "not an object at all",
                    { "name": "Also kept", "url": "https://b/modules.json", "enabled": false },
                ]),
            )]
            .into_iter()
            .collect(),
        );

        let saved = stored(&t.state);
        assert_eq!(
            saved.len(),
            3,
            "the editor must be able to see and fix the bad row"
        );
        assert_eq!(saved[0].url, "https://a/modules.json");
        assert!(saved[0].enabled);
        assert!(saved[1].url.is_empty());
        assert!(!saved[1].enabled);
        assert!(!saved[2].enabled);
    }

    #[tokio::test]
    async fn a_setting_that_is_not_a_list_reads_as_no_extra_registries() {
        let t = crate::test_support::test_app();
        assert!(stored(&t.state).is_empty(), "unset means none");
        t.state.settings.set_patch(
            &t.state.db,
            [(
                "moduleRegistries".to_string(),
                json!("https://a/modules.json"),
            )]
            .into_iter()
            .collect(),
        );
        assert!(stored(&t.state).is_empty());
    }

    fn offering(registry: Registry, ids: &[&str], setup: &[&str]) -> Fetched {
        Fetched {
            setup: setup.iter().map(|id| (*id).to_string()).collect(),
            ..merge_one(
                registry,
                ids.iter().map(|id| module(id, "1.0.0")).collect(),
                None,
                &mut HashSet::new(),
            )
        }
    }

    #[test]
    fn the_setup_offer_is_the_official_registrys_less_what_it_does_not_serve() {
        let fetched = [offering(
            reg("Official", "https://o", true),
            &["tv.kroma.mdns", "tv.kroma.remote"],
            &["tv.kroma.remote", "tv.kroma.gone", "tv.kroma.mdns"],
        )];

        assert_eq!(setup_offer(&fetched), ["tv.kroma.remote", "tv.kroma.mdns"]);
    }

    #[test]
    fn an_added_registry_puts_nothing_in_the_setup() {
        let fetched = [
            offering(reg("Official", "https://o", true), &["tv.kroma.mdns"], &[]),
            offering(
                reg("Extra", "https://e", false),
                &["com.acme.x"],
                &["com.acme.x"],
            ),
        ];

        assert!(setup_offer(&fetched).is_empty());
    }

    #[test]
    fn earlier_third_party_shadows_a_later_one() {
        let merged = merge(vec![
            (reg(OFFICIAL_NAME, "https://o", true), vec![]),
            (
                reg("First", "https://a", false),
                vec![module("tv.x.b", "1.0.0")],
            ),
            (
                reg("Second", "https://b", false),
                vec![module("tv.x.b", "2.0.0")],
            ),
        ]);
        assert_eq!(merged[1].modules[0].version, "1.0.0");
        assert_eq!(merged[2].shadowed, vec!["tv.x.b"]);
    }
}
