use std::collections::BTreeMap;
use std::path::PathBuf;

use serde_json::json;

use super::*;
use crate::db::testing::{TempPool, temp_pool};
use crate::services::settings::keys;

mod views;

/// Every view the admin console can ask for. A view missing here is a view
/// this file's guarantees are never checked against.
const VIEWS: [&str; 5] = ["general", "network", "transcoder", "acquisition", "vpn"];

struct Console {
    pool: TempPool,
    settings: Settings,
    config: Config,
}

impl Console {
    fn new() -> Self {
        let pool = temp_pool("settings-schema");
        let config = Config {
            port: 4040,
            data_dir: PathBuf::from("/data"),
            movies_dirs: vec![PathBuf::from("/media/films")],
            series_dirs: vec![PathBuf::from("/media/tv")],
            ..Default::default()
        };
        Self {
            settings: Settings::load(&pool),
            pool,
            config,
        }
    }

    fn save<const N: usize>(&self, saved: [(&str, Value); N]) {
        let patch = BTreeMap::from(saved.map(|(key, value)| (key.to_owned(), value)));
        self.settings.set_patch(&self.pool, patch);
    }

    fn view(&self, view: &str) -> Vec<SettingGroup> {
        groups(view, &self.settings, &self.config, "en")
    }

    fn every_row(&self, locale: &str) -> Vec<SettingRow> {
        VIEWS
            .iter()
            .flat_map(|view| groups(view, &self.settings, &self.config, locale))
            .flat_map(|group| group.rows)
            .collect()
    }

    fn find(&self, key: &str) -> Option<SettingRow> {
        self.every_row("en").into_iter().find(|row| row.key == key)
    }

    fn row(&self, key: &str) -> SettingRow {
        self.find(key)
            .unwrap_or_else(|| panic!("{key} is not offered"))
    }
}

#[test]
fn every_row_the_console_offers_is_a_key_the_store_will_keep() {
    let known = keys::defaults();

    let orphans: Vec<String> = Console::new()
        .every_row("en")
        .into_iter()
        // `value` displays what the server was started with and `action` is a
        // button: neither is a control a person can change, so neither belongs
        // in the store.
        .filter(|row| row.kind != "action" && row.kind != "value")
        .map(|row| row.key)
        .filter(|key| !known.contains_key(key))
        .collect();

    assert!(
        orphans.is_empty(),
        "the console offers a control whose value set_patch throws away, \
         so the save reports success and changes nothing: {orphans:?}"
    );
}

#[test]
fn every_row_and_every_group_reads_in_words() {
    let console = Console::new();

    let unwritten: Vec<String> = VIEWS
        .iter()
        .flat_map(|view| console.view(view))
        .flat_map(|group| {
            group
                .rows
                .into_iter()
                .map(|row| row.label)
                .chain([group.title])
        })
        .filter(|words| words.starts_with("admin."))
        .collect();

    assert!(unwritten.is_empty(), "{unwritten:?}");
}

#[test]
fn a_row_has_the_hint_under_its_label_only_when_one_is_written() {
    let console = Console::new();

    assert_eq!(
        console.row("smtpTest").desc.as_deref(),
        Some("Sends a test email to your own address with the saved settings.")
    );
    assert_eq!(console.row("smtpHost").desc, None);
    assert_eq!(console.view("network")[0].desc, None);
    assert!(console.view("network")[1].desc.is_some());
}

#[test]
fn no_view_offers_push_configuration_or_leaks_a_stored_credential() {
    let console = Console::new();
    let p8 = "-----BEGIN PRIVATE KEY-----\nMIGTAgEAMBMGByqGSM49\n-----END PRIVATE KEY-----";
    console.save([
        ("notifications.apns.keyP8", json!(p8)),
        ("notifications.apns.keyId", json!("CC53HSPJDR")),
        ("notifications.apns.teamId", json!("TEAM123456")),
        (
            "notifications.fcm.serviceAccount",
            json!("{\"private_key\":\"x\"}"),
        ),
    ]);

    assert!(console.view("notifications").is_empty());

    // A credential a fork stored via the API must never come back out of any
    // view, not just the one that used to display them.
    let wire = serde_json::to_string(&console.every_row("en")).unwrap();
    for secret in [
        "BEGIN PRIVATE KEY",
        "MIGTAgEAMBMGByqGSM49",
        "CC53HSPJDR",
        "TEAM123456",
    ] {
        assert!(!wire.contains(secret), "a view leaked {secret}");
    }
}

#[test]
fn every_select_that_names_its_options_names_each_one() {
    let mismatched: Vec<String> = Console::new()
        .every_row("en")
        .into_iter()
        .filter(|row| {
            row.option_labels
                .as_ref()
                .is_some_and(|labels| labels.len() != row.options.len())
        })
        .map(|row| row.key)
        .collect();

    assert!(mismatched.is_empty(), "{mismatched:?}");
}

#[test]
fn every_select_of_stored_words_or_sentinels_reads_in_the_readers_language() {
    let rows = Console::new().every_row("fr");
    let first = |key: &str| {
        let row = rows.iter().find(|row| row.key == key)?;
        row.option_labels.as_ref()?.first().cloned()
    };

    let shown = [
        ("introDetection", "Désactivée"),
        ("emailDelivery", "Manuel"),
        ("mediaConcurrency", "Automatique"),
        ("hwDevice", "Automatique"),
        ("acqStallHours", "Jamais"),
        ("acqRssMinutes", "Jamais"),
        ("acqMovieLibrary", "Automatique"),
        ("acqSeriesLibrary", "Automatique"),
    ];

    for (key, label) in shown {
        assert_eq!(first(key).as_deref(), Some(label), "{key}");
    }
}

#[test]
fn choices_set_the_stored_values_and_name_each_in_the_readers_language() {
    let row = Console::new().row("introDetection");

    assert_eq!(row.kind, "select");
    assert_eq!(row.options, ["off", "chapters", "fingerprint"]);
    assert_eq!(
        row.option_labels.unwrap(),
        ["Off", "Chapters", "Fingerprint"]
    );
}
