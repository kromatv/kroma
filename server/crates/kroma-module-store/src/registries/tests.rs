use super::listed::*;
use super::*;
use crate::signature::Signing;

fn reg(name: &str, url: &str, official: bool) -> Registry {
    Registry {
        name: name.into(),
        url: url.into(),
        official,
        community: false,
        enabled: true,
        signer: None,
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
        signer: None,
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
fn a_url_of_the_longest_length_is_consulted() {
    let host = "https://x/";
    let longest = format!("{host}{}", "y".repeat(MAX_URL_LEN - host.len()));

    let out = considered(
        "https://official".into(),
        false,
        vec![stored_entry("Longest", &longest, true)],
    );

    assert!(out[2].skipped.is_none());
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
    assert!(out[0].official && !out[0].community && out[0].enabled);
    assert!(out[1].community && !out[1].official);
    assert!(!out[2].official && !out[2].community);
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

fn repository(signer: Option<&str>) -> Registry {
    let entry = StoredRegistry {
        signer: signer.map(str::to_string),
        ..stored_entry("Notes", "https://github.com/acme/notes", true)
    };
    considered("https://official".into(), false, vec![entry]).remove(2)
}

#[test]
fn a_git_repository_only_offers_signed_modules() {
    let added = repository(None);

    assert!(added.skipped.is_none());
    assert_eq!(added.signing(), Signing::Required);
}

#[test]
fn a_registry_added_with_a_key_is_held_to_it() {
    let added = repository(Some("ed25519-key"));

    assert_eq!(added.signing(), Signing::By("ed25519-key".into()));
}

#[test]
fn a_blank_key_holds_a_registry_to_none() {
    let added = repository(Some(" "));

    assert_eq!(added.signing(), Signing::Required);
}

#[test]
fn the_official_registry_is_held_to_kroma_s_keys_wherever_it_is_read_on_its_site() {
    let addresses = [
        crate::DEFAULT_REGISTRY,
        "https://modules.kroma.tv/modules.json",
        "https://modules.kroma.tv",
    ];

    let held = addresses.map(|url| considered(url.into(), true, Vec::new()).remove(0).signing());

    assert_eq!(held, [Signing::Kroma, Signing::Kroma, Signing::Kroma]);
}

#[test]
fn only_kroma_s_own_catalog_is_held_to_its_keys() {
    let community = considered(crate::DEFAULT_REGISTRY.into(), true, Vec::new()).remove(1);
    let elsewhere = "https://modules.kroma.tv.example/registry.json";
    let mirror = considered(elsewhere.into(), true, Vec::new()).remove(0);

    assert_eq!(community.signing(), Signing::Optional);
    assert_eq!(mirror.signing(), Signing::Optional);
}

#[test]
fn a_registry_at_an_address_of_its_own_may_offer_unsigned_modules() {
    let added = stored_entry("Mine", "https://mine/registry.json", true);

    let out = considered("https://official".into(), true, vec![added]);

    assert!(out
        .iter()
        .all(|registry| registry.signing() == Signing::Optional));
}
