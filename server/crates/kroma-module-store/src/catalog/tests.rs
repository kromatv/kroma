use super::parse::{index_url, parse_module, sha256_from_sri};
use super::*;

fn base64_of(hex: &str) -> String {
    use base64::Engine as _;
    base64::engine::general_purpose::STANDARD.encode(hex::decode(hex).unwrap())
}

fn artifact(target: Option<&str>) -> Artifact {
    Artifact {
        target: target.map(str::to_string),
        url: format!("https://x/{}.kmod", target.unwrap_or("universal")),
        size: Some(1),
        sha256: Some("00".into()),
        signature: None,
    }
}

#[test]
fn the_component_is_taken_and_every_native_build_beside_it_is_passed_over() {
    let entry = CatalogModule {
        artifacts: vec![
            artifact(Some("x86_64-unknown-linux-musl")),
            artifact(None),
            artifact(Some("aarch64-apple-darwin")),
        ],
        ..test_module("a.b", "1.0.0")
    };

    let picked = pick_artifact(&entry).unwrap();

    assert!(picked.target.is_none());
    assert_eq!(compat_verdict(&entry), Ok(()));
}

#[test]
fn a_module_published_only_as_native_builds_is_listed_but_not_offered() {
    let entry = CatalogModule {
        artifacts: vec![
            artifact(Some("x86_64-unknown-linux-musl")),
            artifact(Some("aarch64-apple-darwin")),
        ],
        ..test_module("a.b", "1.0.0")
    };

    let refusal = compat_verdict(&entry).unwrap_err();

    assert!(pick_artifact(&entry).is_none());
    assert_eq!(refusal, Refusal::Native);
    assert_eq!(
        serde_json::to_value(&refusal).unwrap(),
        json!({ "kind": "native" })
    );
    assert!(refusal.reason().contains("native build"), "{}", refusal.reason());
}

#[test]
fn an_sri_checksum_becomes_the_hex_digest_the_installer_compares() {
    let hex = "ab".repeat(32);
    let sri = format!("sha256-{}", base64_of(&hex));
    assert_eq!(sha256_from_sri(&sri).as_deref(), Some(hex.as_str()));
    assert_eq!(
        sha256_from_sri(&format!("  {sri}  ")).as_deref(),
        Some(hex.as_str())
    );
}

#[test]
fn an_integrity_this_server_cannot_check_is_refused_rather_than_trusted() {
    assert!(sha256_from_sri("md5-abc").is_none());
    assert!(sha256_from_sri("nonsense").is_none());
    assert!(sha256_from_sri("sha256-!!!").is_none());
    assert!(sha256_from_sri("sha256-3q2+7w==").is_none());
}

#[test]
fn parse_reads_an_rfc_110_record() {
    let rfc: Value = serde_json::from_str(&format!(
        r#"{{ "id": "a.b", "name": "AB", "version": "0.2.0", "engines": {{ "server": ">=0.1.4" }},
              "dependencies": {{ "c.d": "^0.1.0" }},
              "optionalDependencies": {{ "g.h": "^0.2.0" }},
              "artifacts": [{{ "target": "x86_64-unknown-linux-musl",
                               "url": "https://x/a.b.kmod", "size": 5,
                               "integrity": "sha256-{}" }}] }}"#,
        base64_of(&"cd".repeat(32)),
    ))
    .unwrap();
    let m = parse_module(&rfc).unwrap();
    assert_eq!(
        m.dependencies,
        vec![("c.d".to_string(), Some("^0.1.0".to_string()))]
    );
    assert_eq!(
        m.optional_dependencies,
        vec![("g.h".to_string(), Some("^0.2.0".to_string()))]
    );
    assert_eq!(
        m.artifacts[0].sha256.as_deref(),
        Some("cd".repeat(32).as_str())
    );
}

fn signed(signature: &str) -> CatalogModule {
    let rfc: Value = serde_json::from_str(&format!(
        r#"{{ "id": "a.b", "version": "0.2.0",
              "artifacts": [{{ "url": "https://x/a.b.kmod", "sha256": "00", "signature": {signature} }}] }}"#,
    ))
    .unwrap();
    parse_module(&rfc).unwrap()
}

#[test]
fn an_artifact_signature_is_read_with_its_key() {
    let m = signed(r#"{ "publicKey": "ed25519-key", "value": "c2ln" }"#);

    let signature = m.artifacts[0].signature.as_ref().unwrap();

    assert_eq!(signature.public_key, "ed25519-key");
    assert_eq!(signature.value, "c2ln");
}

#[test]
fn a_null_signature_reads_as_unsigned() {
    let m = signed("null");

    assert!(m.artifacts[0].signature.is_none());
}

#[test]
fn a_signature_that_is_not_one_is_kept_so_the_install_refuses_it() {
    let m = signed(r#""signed""#);

    let signature = m.artifacts[0].signature.as_ref().unwrap();

    assert!(signature.public_key.is_empty() && signature.value.is_empty());
}

#[test]
fn a_descriptor_is_followed_to_the_index_beside_it_and_a_catalog_is_not() {
    let descriptor: Value = serde_json::from_str(
        r#"{ "apiVersion": 1, "name": "R", "url": "https://elsewhere.example",
             "modules": ["a.b", "c.d"] }"#,
    )
    .unwrap();
    assert_eq!(
        index_url(&descriptor, "https://r.example/registry.json")
            .unwrap()
            .as_deref(),
        Some("https://r.example/index.json"),
    );

    let catalog: Value =
        serde_json::from_str(r#"{ "apiVersion": 1, "modules": [{ "id": "a.b" }] }"#).unwrap();
    assert!(index_url(&catalog, "https://r.example/modules.json")
        .unwrap()
        .is_none());
}

#[tokio::test]
async fn a_blank_registry_address_reads_as_the_built_in_one() {
    let t = crate::test_support::test_app();
    crate::test_support::store_settings(&t, &[("moduleRegistryUrl", json!(" "))]);

    assert_eq!(registry_url(&t.state), crate::DEFAULT_REGISTRY);
}

#[test]
fn a_registry_speaking_a_newer_contract_is_refused() {
    let future: Value =
        serde_json::from_str(r#"{ "apiVersion": 2, "modules": ["a.b"] }"#).unwrap();
    let err = index_url(&future, "https://r.example/registry.json").unwrap_err();
    assert!(err.to_string().contains("apiVersion 2"), "{err}");
}

#[test]
fn parse_reads_a_full_record() {
    let entry: Value = serde_json::from_str(
        r#"{ "schemaVersion": 2, "id": "a.b", "name": "AB", "version": "0.2.0",
             "engines": { "server": ">=0.1.4" }, "library": false,
             "dependencies": { "c.d": "^0.1.0", "e.f": "*" },
             "optionalDependencies": { "g.h": "^0.2.0" },
             "contributes": [{ "point": "tv.kroma.torrents/download-client", "id": "qbittorrent", "label": "qBittorrent" }],
             "consumes": [{ "point": "tv.kroma.indexer/search" }, { "point": "tv.kroma.torrents/download-client", "id": "rqbit" }],
             "artifacts": [{ "target": "x86_64-unknown-linux-musl",
                             "url": "https://x/a.b-x86_64-unknown-linux-musl.kmod",
                             "size": 5, "sha256": "ab" }] }"#,
    )
    .unwrap();
    let m = parse_module(&entry).unwrap();
    assert_eq!(m.schema_version, 2);
    assert_eq!(m.version, "0.2.0");
    assert_eq!(m.engines.get("server").map(String::as_str), Some(">=0.1.4"));
    assert_eq!(
        m.dependencies,
        vec![
            ("c.d".to_string(), Some("^0.1.0".to_string())),
            ("e.f".to_string(), None)
        ]
    );
    assert_eq!(
        m.optional_dependencies,
        vec![("g.h".to_string(), Some("^0.2.0".to_string()))]
    );
    assert_eq!(
        m.contributes,
        vec![(
            "tv.kroma.torrents/download-client".to_string(),
            Some("qbittorrent".to_string())
        )]
    );
    assert_eq!(
        m.consumes,
        vec![
            ("tv.kroma.indexer/search".to_string(), None),
            (
                "tv.kroma.torrents/download-client".to_string(),
                Some("rqbit".to_string())
            ),
        ]
    );
    assert_eq!(m.artifacts.len(), 1);
    assert_eq!(
        m.artifacts[0].target.as_deref(),
        Some("x86_64-unknown-linux-musl")
    );
}

#[test]
fn a_record_built_for_another_contract_is_listed_but_not_offered() {
    let old: Value = serde_json::from_str(
        r#"{ "id": "a.b", "name": "AB", "version": "0.1.0",
             "artifacts": [{ "target": null, "url": "https://x/a.b.kmod" }] }"#,
    )
    .unwrap();
    let m = parse_module(&old).unwrap();
    assert_eq!(m.schema_version, 0);
    let refusal = compat_verdict(&m).unwrap_err();
    assert_eq!(
        refusal,
        Refusal::Schema {
            built: 0,
            speaks: u64::from(kroma_module_manifest::MODULE_SCHEMA_VERSION)
        }
    );
    assert!(refusal.reason().contains("manifest schema v0"));
}

fn torrents_row() -> Value {
    json!({
        "id": "tv.kroma.torrents", "name": "Torrents", "version": "0.6.33",
        "permissions": { "run": ["rqbit", "curl"] },
        "storage": { "core": { "read": ["downloads", "users.email"], "write": ["downloads"] } },
        "settings": { "read": ["rqbitPort"], "write": ["rqbitPort"] },
        "helpers": { "rqbit": { "assets": { "linux-x86_64": {
            "url": "https://github.com/ikatson/rqbit/releases/download/v8/rqbit-linux",
            "sha256": "ab".repeat(32)
        } } } },
        "artifacts": []
    })
}

#[test]
fn a_row_carries_the_storage_settings_and_helpers_its_manifest_declares() {
    let m = parse_module(&torrents_row()).unwrap();

    let storage = m.declaration.storage.as_ref().unwrap();
    assert_eq!(storage.core.read, ["downloads", "users.email"]);
    assert_eq!(m.declaration.settings.as_ref().unwrap().write, ["rqbitPort"]);
    assert!(m.declaration.helpers.as_ref().unwrap().contains_key("rqbit"));
}

#[test]
fn a_row_from_a_catalog_that_predates_them_reads_as_not_saying() {
    let older = json!({
        "id": "tv.kroma.torrents", "name": "Torrents", "version": "0.6.33",
        "permissions": { "run": ["rqbit"] }, "artifacts": []
    });

    let m = parse_module(&older).unwrap();

    assert!(m.declaration.permissions.is_some());
    assert!(m.declaration.storage.is_none());
    assert!(m.declaration.settings.is_none());
    assert!(m.declaration.helpers.is_none());
}

#[test]
fn a_declaration_this_server_cannot_read_is_dropped_rather_than_guessed() {
    let mut row = torrents_row();
    row["helpers"] = json!({ "rqbit": { "assets": {}, "extra": true } });
    row["settings"] = json!({ "read": "rqbitPort" });

    let m = parse_module(&row).unwrap();

    assert!(m.declaration.helpers.is_none());
    assert!(m.declaration.settings.is_none());
    assert!(m.declaration.storage.is_some());
}

#[test]
fn every_store_row_names_what_the_module_reaches() {
    let m = parse_module(&torrents_row()).unwrap();

    let brief = crate::plan::entry_brief(&m);

    assert_eq!(brief["storage"]["core"]["read"][1], "users.email");
    assert_eq!(brief["settings"]["read"][0], "rqbitPort");
    assert_eq!(
        brief["helpers"]["rqbit"]["assets"]["linux-x86_64"]["sha256"],
        "ab".repeat(32)
    );
    assert_eq!(brief["permissions"]["run"][1], "curl");
}

fn filling_row() -> Value {
    let mut row = torrents_row();
    row["ui"] = json!({
        "title.actions": [{ "id": "find", "label": "actions.find", "call": "/find" }],
        "requests.detail": "search",
    });
    row["contributes"] = json!([{ "point": "home-row", "id": "airing" }]);
    row
}

#[test]
fn a_store_row_names_the_places_it_fills_less_a_slot_this_server_cannot_read() {
    let m = parse_module(&filling_row()).unwrap();

    let row = row::store_row(&m, "Official", None);

    assert_eq!(row["ui"]["title.actions"][0]["call"], "/find");
    assert!(row["ui"].get("requests.detail").is_none());
    assert_eq!(row["contributes"][0]["point"], "home-row");
}

#[test]
fn a_plan_row_names_the_places_the_module_fills_and_the_points_it_answers() {
    let m = parse_module(&filling_row()).unwrap();

    let brief = crate::plan::entry_brief(&m);

    assert_eq!(brief["ui"]["title.actions"][0]["id"], "find");
    assert_eq!(brief["contributes"][0]["id"], "airing");
}

#[test]
fn a_row_from_a_catalog_that_predates_places_fills_none() {
    let m = parse_module(&torrents_row()).unwrap();

    assert!(m.ui.is_empty());
}

#[test]
fn an_update_that_reads_more_account_data_widens_what_was_granted() {
    let installed: ModuleManifest = serde_json::from_value(json!({
        "id": "tv.kroma.torrents", "name": "Torrents", "version": "0.6.32",
        "permissions": { "run": ["rqbit", "curl"] },
        "storage": { "core": { "read": ["downloads"], "write": ["downloads"] } },
        "settings": { "read": ["rqbitPort"], "write": ["rqbitPort"] }
    }))
    .unwrap();
    let offered = parse_module(&torrents_row()).unwrap();
    let mut silent = parse_module(&torrents_row()).unwrap();
    silent.declaration.storage = None;

    assert!(widens_access(&offered, Some(&installed)));
    assert!(!widens_access(&silent, Some(&installed)));
    assert!(!widens_access(&offered, None));
}

fn reading(tables: &[&str], core: &str) -> CatalogModule {
    let mut m = CatalogModule {
        artifacts: vec![artifact(None)],
        ..test_module("tv.x.ledger", "1.0.0")
    };
    m.declaration.storage = Some(Storage {
        core: kroma_module_manifest::CoreScope {
            read: tables.iter().map(|t| (*t).to_string()).collect(),
            write: Vec::new(),
        },
        adopt: Vec::new(),
    });
    m.engines.insert("core".into(), core.into());
    m
}

#[test]
fn a_module_that_needs_a_newer_core_schema_is_listed_with_both_versions() {
    let has = crate::core_schema().version;
    let needs = (has + 1).to_string();
    let entry = reading(&["downloads"], &needs);

    let refusal = compat_verdict(&entry).unwrap_err();

    assert_eq!(
        serde_json::to_value(&refusal).unwrap(),
        json!({ "kind": "coreSchema", "needs": needs, "has": has })
    );
    assert_eq!(
        refusal.reason(),
        format!("requires core schema {needs} (this server's is {has})")
    );
}

#[test]
fn a_module_built_before_this_server_dropped_item_columns_names_the_table() {
    let entry = reading(&["items", "users.username"], "1");

    let refusal = compat_verdict(&entry).unwrap_err();

    assert_eq!(
        serde_json::to_value(&refusal).unwrap(),
        json!({ "kind": "coreTable", "table": "items", "built": 1, "changed": 5 })
    );
}

#[test]
fn a_module_built_against_this_core_schema_is_offered() {
    let current = crate::core_schema().version.to_string();
    let entry = reading(&["downloads", "items"], &current);

    assert_eq!(compat_verdict(&entry), Ok(()));
}

fn worded(words: Value) -> CatalogModule {
    let mut row = json!({ "id": "a.b", "name": "AB", "version": "1.0.0" });
    row.as_object_mut()
        .unwrap()
        .extend(words.as_object().unwrap().clone());
    parse_module(&row).unwrap()
}

#[test]
fn a_row_carries_its_sentence_and_its_words_in_each_language() {
    let m = worded(json!({
        "tagline": "Watch away from home.",
        "news": { "2026-12-26": "Opens at once." },
        "translations": {
            "fr": { "name": "Accès à distance", "news": { "2026-12-26": "S'ouvre aussitôt." } },
            "pt-BR": { "tagline": "Assista" }
        }
    }));
    let row = row::store_row(&m, "Official", None);

    assert_eq!(m.tagline.as_deref(), Some("Watch away from home."));
    assert_eq!(row["news"]["2026-12-26"], "Opens at once.");
    assert_eq!(m.translations["fr"].news["2026-12-26"], "S'ouvre aussitôt.");
    assert_eq!(
        m.translations["fr"].name.as_deref(),
        Some("Accès à distance")
    );
    assert_eq!(m.translations["pt-BR"].tagline.as_deref(), Some("Assista"));
}

#[test]
fn words_filed_under_something_that_is_not_a_language_are_dropped() {
    let m = worded(json!({ "translations": {
        "French": { "name": "X" }, "f": { "name": "X" }, "fr-": { "name": "X" },
        "fr_CH": { "name": "X" }, "de": { "name": "Fernzugriff" }
    } }));

    assert_eq!(m.translations.keys().collect::<Vec<_>>(), ["de"]);
}

#[test]
fn a_language_tag_is_read_up_to_35_letters() {
    let longest = "fr-abcdefgh-abcdefgh-abcdefgh-abcde";
    let longer = format!("{longest}f");

    let read = [longest, &longer].map(super::words::is_language);

    assert_eq!(read, [true, false]);
}

#[test]
fn a_row_is_a_library_only_when_it_says_so_and_its_picture_is_an_inline_one_of_a_sane_size() {
    let picture = |letters: usize| format!("data:image/png;base64,{}", "A".repeat(letters - 22));
    let icon = |icon: String| worded(json!({ "icon": icon })).icon;

    assert!(!worded(json!({})).library);
    assert!(worded(json!({ "library": true })).library);
    assert!(icon(picture(MAX_ICON_LEN)).is_some());
    assert_eq!(icon(picture(MAX_ICON_LEN + 1)), None);
    assert_eq!(icon("https://x/icon.png".into()), None);
}

#[test]
fn a_word_past_its_bound_or_not_a_string_reads_as_not_said() {
    let long = "x".repeat(1001);
    let m = worded(json!({
        "tagline": long,
        "translations": { "fr": { "name": 7, "tagline": "  " }, "de": { "name": "Fernzugriff", "tagline": long } }
    }));

    let longest = worded(json!({ "tagline": "x".repeat(1000) }));

    assert!(longest.tagline.is_some());
    assert_eq!(m.tagline, None);
    assert!(!m.translations.contains_key("fr"));
    assert_eq!(m.translations["de"].tagline, None);
}

#[test]
fn a_row_with_no_words_reads_in_its_english_alone() {
    let m = worded(json!({}));

    assert_eq!(m.tagline, None);
    assert!(m.translations.is_empty());
}

#[test]
fn a_row_says_who_made_the_module_and_drops_an_address_no_browser_should_open() {
    let m = worded(json!({
        "author": "Acme", "license": "MIT", "category": "library",
        "repository": "https://github.com/acme/ab", "homepage": "javascript:alert(1)"
    }));

    assert_eq!(m.about.author.as_deref(), Some("Acme"));
    assert_eq!(m.about.license.as_deref(), Some("MIT"));
    assert_eq!(m.about.category.as_deref(), Some("library"));
    assert_eq!(
        m.about.repository.as_deref(),
        Some("https://github.com/acme/ab")
    );
    assert_eq!(m.about.homepage, None);
}

#[test]
fn a_descriptor_offers_the_setup_each_module_once_in_its_order() {
    let descriptor = json!({ "setup": ["b", 3, "a", "b", null] });

    assert_eq!(super::words::setup(&descriptor), ["b", "a"]);
    assert!(super::words::setup(&json!({ "setup": "a" })).is_empty());
}

#[test]
fn a_descriptor_offers_32_modules_at_most() {
    let ids: Vec<String> = (0..40).map(|n| format!("m{n}")).collect();

    assert_eq!(super::words::setup(&json!({ "setup": ids })), ids[..32]);
}
