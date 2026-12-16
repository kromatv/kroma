//! The admin settings-view schema: the grouped, localised rows the console
//! renders, with each row's current value overlaid from the store.

use super::ratings_country::ratings_country_row;
use super::thresholds::{PLAYED_THRESHOLD_KEY, RESUME_THRESHOLD_KEY, threshold_row};
use super::tmdb_language::metadata_language_row;
use std::sync::OnceLock;

use serde::Serialize;
use serde_json::{json, Value};

use crate::i18n;

use super::option_labels::INTRO_DETECTION;
use super::option_names::OptionNames;
use super::store::Settings;

// Must come from the server binary: `env!("CARGO_PKG_VERSION")` here would be the
// engine crate's stale version, not the released server's.
static BUILD_INFO: OnceLock<Build> = OnceLock::new();

/// What the running binary is: its released version, the commit it was built
/// from, when it was built, the target triple it was built for, and the CI
/// build number (minutes since 2020; 0 for a local build).
#[derive(Debug, Clone)]
pub struct Build {
    pub version: String,
    pub commit: String,
    pub built: String,
    pub target: String,
    pub number: u64,
}

/// Call once from the server binary; later calls are ignored.
pub fn set_build_info(
    version: impl Into<String>,
    commit: impl Into<String>,
    built: impl Into<String>,
    target: impl Into<String>,
    number: &str,
) {
    let _ = BUILD_INFO.set(Build {
        version: version.into(),
        commit: commit.into(),
        built: built.into(),
        target: target.into(),
        number: number.trim().parse().unwrap_or(0),
    });
}

/// What the binary reported at startup, or an "unknown" stand-in in a test or a
/// unit build where nothing called [`set_build_info`].
pub fn build_info() -> Build {
    BUILD_INFO.get().cloned().unwrap_or_else(|| Build {
        version: env!("CARGO_PKG_VERSION").to_string(),
        commit: "unknown".to_string(),
        built: "unknown".to_string(),
        target: "unknown".to_string(),
        number: 0,
    })
}

fn version_label() -> String {
    let b = build_info();
    format!("{} ({} · {})", b.version, b.commit, b.built)
}

// The identifier is shown only once it exists, because a server that has never
// reported has nothing minted and nothing to erase. Seeing it is what lets an
// operator have that row deleted.
fn privacy_rows(settings: &Settings, t: &impl Fn(&str) -> String) -> Vec<SettingRow> {
    let toggles = [
        ("anonStats", "admin.anonStats", "admin.anonStatsHint"),
        (
            "anonStatsUsage",
            "admin.anonStatsUsage",
            "admin.anonStatsUsageHint",
        ),
        (
            "anonStatsStatistics",
            "admin.anonStatsStatistics",
            "admin.anonStatsStatisticsHint",
        ),
    ];
    let mut rows: Vec<SettingRow> = toggles
        .into_iter()
        .map(|(key, label, hint)| {
            row(
                key,
                t(label),
                Some(t(hint)),
                "toggle",
                &[],
                settings.get(key),
                true,
            )
        })
        .collect();
    let id = settings.get_str("statsId", "");
    if !id.trim().is_empty() {
        rows.push(row(
            "statsId",
            t("admin.statsId"),
            Some(t("admin.statsIdHint")),
            "value",
            &[],
            json!(id),
            true,
        ));
    }
    rows
}

#[derive(Debug, Clone, Serialize)]
pub struct SettingRow {
    pub key: String,
    pub label: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub desc: Option<String>,
    pub kind: &'static str,
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub options: Vec<String>,
    #[serde(rename = "optionLabels", skip_serializing_if = "Option::is_none")]
    pub option_labels: Option<Vec<String>>,
    pub value: Value,
    pub applied: bool,
    // `secret` rows only: whether a value is stored. The value itself never
    // leaves the server.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub configured: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub names: Option<OptionNames>,
}

#[derive(Debug, Clone, Serialize)]
pub struct SettingGroup {
    pub title: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub desc: Option<String>,
    pub rows: Vec<SettingRow>,
}

/// The grouped schema for one admin settings view; an unknown view yields no
/// groups.
pub fn groups(
    view: &str,
    settings: &Settings,
    config: &crate::config::Config,
    locale: &str,
) -> Vec<SettingGroup> {
    let g = |key: &str| settings.get(key);
    // Select `options` are persisted *values*, so they are deliberately not
    // translated: only labels, hints, group titles and descriptions are.
    let t = |key: &str| i18n::t(locale, key, &[]);
    let group = |title: &str, desc: Option<&str>, rows: Vec<SettingRow>| SettingGroup {
        title: t(title),
        desc: desc.map(t),
        rows,
    };
    // Only settings the server actually enforces are surfaced, never a stored-but-
    // unused control shown with a "preference saved only" badge.
    match view {
        "general" => vec![
            group(
                "admin.serverIdentity",
                Some("admin.serverIdentityDesc"),
                vec![
                    row(
                        "serverName",
                        t("admin.serverName"),
                        Some(t("admin.serverNameHint")),
                        "text",
                        &[],
                        g("serverName"),
                        true,
                    ),
                    metadata_language_row(locale, g("tmdbLanguage")),
                    ratings_country_row(locale, g(super::RATINGS_COUNTRY_KEY)),
                    row(
                        "version",
                        t("admin.version"),
                        None,
                        "value",
                        &[],
                        json!(version_label()),
                        true,
                    ),
                ],
            ),
            group(
                "admin.preferences",
                Some("admin.preferencesDesc"),
                vec![
                    row(
                        "watchAutoScan",
                        t("admin.watchAutoScan"),
                        Some(t("admin.watchAutoScanHint")),
                        "toggle",
                        &[],
                        g("watchAutoScan"),
                        true,
                    ),
                    row(
                        "autoUpdate",
                        t("admin.autoUpdate"),
                        None,
                        "toggle",
                        &[],
                        g("autoUpdate"),
                        true,
                    ),
                    row(
                        "updateChannel",
                        t("admin.updateChannel"),
                        Some(t("admin.updateChannelHint")),
                        "select",
                        &["Stable", "Canary"],
                        json!(crate::services::updates::channel(settings)),
                        true,
                    ),
                    row(
                        "showRecentHome",
                        t("admin.showRecentHome"),
                        None,
                        "toggle",
                        &[],
                        g("showRecentHome"),
                        true,
                    ),
                    row(
                        "publicUserList",
                        t("admin.publicUserList"),
                        Some(t("admin.publicUserListHint")),
                        "toggle",
                        &[],
                        g("publicUserList"),
                        true,
                    ),
                    row(
                        "themeSongs",
                        t("admin.themeSongs"),
                        Some(t("admin.themeSongsHint")),
                        "toggle",
                        &[],
                        g("themeSongs"),
                        true,
                    ),
                    row(
                        "introDetection",
                        t("admin.introDetection"),
                        Some(t("admin.introDetectionHint")),
                        "select",
                        &[],
                        g("introDetection"),
                        true,
                    )
                    .with_choices(&INTRO_DETECTION, t),
                    threshold_row(locale, RESUME_THRESHOLD_KEY, g(RESUME_THRESHOLD_KEY)),
                    threshold_row(locale, PLAYED_THRESHOLD_KEY, g(PLAYED_THRESHOLD_KEY)),
                ],
            ),
            group(
                "admin.privacy",
                Some("admin.privacyDesc"),
                privacy_rows(settings, &t),
            ),
        ],
        "network" => vec![
            group(
                "admin.portsDiscovery",
                None,
                vec![
                    row(
                        "publicAddress",
                        t("admin.publicAddress"),
                        None,
                        "value",
                        &[],
                        json!(public_address(config)),
                        true,
                    ),
                    row(
                        "port",
                        t("admin.port"),
                        Some(t("admin.portHint")),
                        "value",
                        &[],
                        json!(config.port.to_string()),
                        true,
                    ),
                    row(
                        "localDiscovery",
                        t("admin.localDiscovery"),
                        Some(t("admin.localDiscoveryHint")),
                        "toggle",
                        &[],
                        g("localDiscovery"),
                        true,
                    ),
                    row(
                        "localNetworks",
                        t("admin.localNetworks"),
                        Some(t("admin.localNetworksHint")),
                        "text",
                        &[],
                        g("localNetworks"),
                        true,
                    ),
                    row(
                        crate::services::direct::ENABLED_KEY,
                        t("admin.directConnections"),
                        Some(t("admin.directConnectionsHint")),
                        "toggle",
                        &[],
                        g(crate::services::direct::ENABLED_KEY),
                        true,
                    ),
                    row(
                        "httpsEnabled",
                        t("admin.httpsEnabled"),
                        Some(t("admin.httpsEnabledHint")),
                        "toggle",
                        &[],
                        g("httpsEnabled"),
                        true,
                    ),
                    row(
                        "httpsPort",
                        t("admin.httpsPort"),
                        Some(t("admin.httpsPortHint")),
                        "text",
                        &[],
                        g("httpsPort"),
                        true,
                    ),
                    row(
                        "httpsRedirect",
                        t("admin.httpsRedirect"),
                        Some(t("admin.httpsRedirectHint")),
                        "toggle",
                        &[],
                        g("httpsRedirect"),
                        true,
                    ),
                ],
            ),
            group(
                "admin.email",
                Some("admin.emailDesc"),
                vec![
                    row(
                        "emailDelivery",
                        t("admin.emailDelivery"),
                        Some(t("admin.emailDeliveryHint")),
                        "select",
                        &[],
                        json!(super::email_delivery(settings).as_str()),
                        true,
                    )
                    .with_choices(&super::EmailDelivery::CHOICES, t),
                    row(
                        "smtpHost",
                        t("admin.smtpHost"),
                        None,
                        "text",
                        &[],
                        g("smtpHost"),
                        true,
                    ),
                    row(
                        "smtpPort",
                        t("admin.smtpPort"),
                        None,
                        "text",
                        &[],
                        g("smtpPort"),
                        true,
                    ),
                    row(
                        "smtpUsername",
                        t("admin.smtpUsername"),
                        None,
                        "text",
                        &[],
                        g("smtpUsername"),
                        true,
                    ),
                    row(
                        "smtpFrom",
                        t("admin.smtpFrom"),
                        Some(t("admin.smtpFromHint")),
                        "text",
                        &[],
                        g("smtpFrom"),
                        true,
                    ),
                    password_row(
                        "smtpPassword",
                        t("admin.smtpPassword"),
                        Some(t("admin.smtpPasswordHint")),
                        !settings.get_str("smtpPassword", "").is_empty(),
                    ),
                    action_row(
                        "smtpTest",
                        t("admin.smtpTest"),
                        Some(t("admin.smtpTestHint")),
                    ),
                    action_row(
                        "relayTest",
                        t("admin.relayTest"),
                        Some(t("admin.relayTestHint")),
                    ),
                ],
            ),
        ],
        "transcoder" => vec![group(
            "admin.qualityPerf",
            Some("admin.qualityPerfDesc"),
            vec![
                row(
                    "maxConcurrent",
                    t("admin.maxConcurrent"),
                    Some(t("admin.maxConcurrentHint")),
                    "select",
                    &["2", "4", "8", "12", "16", "24", "32"],
                    g("maxConcurrent"),
                    true,
                ),
                row(
                    "mediaConcurrency",
                    t("admin.mediaConcurrency"),
                    Some(t("admin.mediaConcurrencyHint")),
                    "select",
                    &["0", "1", "2", "3", "4", "6", "8", "12", "16"],
                    g("mediaConcurrency"),
                    true,
                )
                .naming("0", &t("admin.optionAuto")),
                super::encoder::row(settings, locale),
                row(
                    "transcodeDir",
                    t("admin.transcodeDir"),
                    None,
                    "value",
                    &[],
                    json!(transcode_dir(config)),
                    true,
                ),
            ],
        )],
        "acquisition" => {
            // Import-target selects offer the configured libraries by name;
            // "Auto" means the first library of the matching kind.
            let libs = super::library_defs(settings, config).unwrap_or_default();
            let lib_options = |kind: &str| -> Vec<String> {
                let mut opts = vec!["Auto".to_string()];
                opts.extend(
                    libs.iter()
                        .filter(|d| d.kind == kind || d.kind.is_empty())
                        .map(|d| d.name.clone()),
                );
                opts
            };
            let movie_opts = lib_options("movies");
            let show_opts = lib_options("shows");
            vec![
                group(
                    "admin.acqGeneral",
                    Some("admin.acqGeneralDesc"),
                    vec![
                        row(
                            "acqEnabled",
                            t("admin.acqEnabled"),
                            Some(t("admin.acqEnabledHint")),
                            "toggle",
                            &[],
                            g("acqEnabled"),
                            true,
                        ),
                        row(
                            "acqAutoApprove",
                            t("admin.acqAutoApprove"),
                            Some(t("admin.acqAutoApproveHint")),
                            "toggle",
                            &[],
                            g("acqAutoApprove"),
                            true,
                        ),
                        row(
                            "acqDeleteAfterImport",
                            t("admin.acqDeleteAfterImport"),
                            Some(t("admin.acqDeleteAfterImportHint")),
                            "toggle",
                            &[],
                            g("acqDeleteAfterImport"),
                            true,
                        ),
                        row(
                            "acqReplaceOnUpgrade",
                            t("admin.acqReplaceOnUpgrade"),
                            Some(t("admin.acqReplaceOnUpgradeHint")),
                            "toggle",
                            &[],
                            g("acqReplaceOnUpgrade"),
                            true,
                        ),
                        row(
                            "downloadFolders",
                            t("admin.downloadFolders"),
                            Some(t("admin.downloadFoldersHint")),
                            "text",
                            &[],
                            g("downloadFolders"),
                            true,
                        ),
                        row(
                            "acqRecycleBin",
                            t("admin.acqRecycleBin"),
                            Some(t("admin.acqRecycleBinHint")),
                            "text",
                            &[],
                            g("acqRecycleBin"),
                            true,
                        ),
                        row(
                            "acqRecycleDays",
                            t("admin.acqRecycleDays"),
                            None,
                            "select",
                            &["1", "7", "14", "30", "90"],
                            g("acqRecycleDays"),
                            true,
                        ),
                        row(
                            "acqStallHours",
                            t("admin.acqStallHours"),
                            Some(t("admin.acqStallHoursHint")),
                            "select",
                            &["0", "12", "24", "48", "72", "168"],
                            g("acqStallHours"),
                            true,
                        )
                        .naming("0", &t("admin.optionNever")),
                        row(
                            "acqRssMinutes",
                            t("admin.acqRssMinutes"),
                            Some(t("admin.acqRssMinutesHint")),
                            "select",
                            &["0", "15", "30", "60", "120"],
                            g("acqRssMinutes"),
                            true,
                        )
                        .naming("0", &t("admin.optionNever")),
                        row(
                            "acqMovieLibrary",
                            t("admin.acqMovieLibrary"),
                            None,
                            "select",
                            &movie_opts.iter().map(String::as_str).collect::<Vec<_>>(),
                            g("acqMovieLibrary"),
                            true,
                        )
                        .naming("Auto", &t("admin.optionAuto")),
                        row(
                            "acqSeriesLibrary",
                            t("admin.acqSeriesLibrary"),
                            None,
                            "select",
                            &show_opts.iter().map(String::as_str).collect::<Vec<_>>(),
                            g("acqSeriesLibrary"),
                            true,
                        )
                        .naming("Auto", &t("admin.optionAuto")),
                    ],
                ),
                group(
                    "admin.acqEngine",
                    Some("admin.acqEngineDesc"),
                    vec![
                        row(
                            "rqbitPort",
                            t("admin.rqbitPort"),
                            Some(t("admin.rqbitPortHint")),
                            "text",
                            &[],
                            g("rqbitPort"),
                            true,
                        ),
                        row(
                            "rqbitDownKbps",
                            t("admin.rqbitDownKbps"),
                            Some(t("admin.rqbitRateHint")),
                            "text",
                            &[],
                            g("rqbitDownKbps"),
                            true,
                        ),
                        row(
                            "rqbitUpKbps",
                            t("admin.rqbitUpKbps"),
                            Some(t("admin.rqbitRateHint")),
                            "text",
                            &[],
                            g("rqbitUpKbps"),
                            true,
                        ),
                    ],
                ),
            ]
        }
        // There is deliberately no "notifications" view: push has no per-server
        // configuration, so it falls through to `_ => Vec::new()`.
        "vpn" => vec![group(
            "admin.acqVpn",
            Some("admin.acqVpnDesc"),
            vec![
                row(
                    "vpnKillSwitch",
                    t("admin.vpnKillSwitch"),
                    Some(t("admin.vpnKillSwitchHint")),
                    "toggle",
                    &[],
                    g("vpnKillSwitch"),
                    true,
                ),
                row(
                    "vpnCheckUrl",
                    t("admin.vpnCheckUrl"),
                    None,
                    "text",
                    &[],
                    g("vpnCheckUrl"),
                    true,
                ),
                row(
                    "acqIndexersUseVpn",
                    t("admin.vpnRouteIndexers"),
                    Some(t("admin.vpnRouteIndexersHint")),
                    "toggle",
                    &[],
                    g("acqIndexersUseVpn"),
                    true,
                ),
                row(
                    "acqFlaresolverrUrl",
                    t("admin.acqFlaresolverr"),
                    Some(t("admin.acqFlaresolverrHint")),
                    "text",
                    &[],
                    g("acqFlaresolverrUrl"),
                    true,
                ),
            ],
        )],
        _ => Vec::new(),
    }
}

fn row(
    key: &str,
    label: String,
    desc: Option<String>,
    kind: &'static str,
    options: &[&str],
    value: Value,
    applied: bool,
) -> SettingRow {
    SettingRow {
        key: key.to_string(),
        label,
        desc,
        kind,
        options: options.iter().map(ToString::to_string).collect(),
        option_labels: None,
        value,
        applied,
        configured: None,
        names: None,
    }
}

fn secret_row(key: &str, label: String, desc: Option<String>, configured: bool) -> SettingRow {
    SettingRow {
        kind: "secret",
        configured: Some(configured),
        ..action_row(key, label, desc)
    }
}

/// A single-line write-only credential (a password, not a PEM): same "never
/// sent back" rule as `secret`, but masked and single-line on the client.
fn password_row(key: &str, label: String, desc: Option<String>, configured: bool) -> SettingRow {
    SettingRow {
        kind: "password",
        ..secret_row(key, label, desc, configured)
    }
}

/// A button that runs a server-side action named by `key` (the client maps the
/// key to its endpoint). No value, nothing persisted.
fn action_row(key: &str, label: String, desc: Option<String>) -> SettingRow {
    SettingRow {
        key: key.to_string(),
        label,
        desc,
        kind: "action",
        options: vec![],
        option_labels: None,
        value: Value::Null,
        applied: true,
        configured: None,
        names: None,
    }
}

fn transcode_dir(config: &crate::config::Config) -> String {
    config.data_dir.join("hls").to_string_lossy().to_string()
}

fn public_address(config: &crate::config::Config) -> String {
    config
        .web_url
        .clone()
        .unwrap_or_else(|| format!(":{}", config.port))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::testing::TempPool;
    use std::path::PathBuf;

    fn test_pool() -> TempPool {
        crate::db::testing::temp_pool("settings-schema")
    }

    fn test_config() -> crate::config::Config {
        crate::config::Config {
            host: "0.0.0.0".to_string(),
            port: 4040,
            data_dir: PathBuf::from("/data"),
            tmdb_language: "en-US".to_string(),
            ..Default::default()
        }
    }

    fn find_row<'a>(groups: &'a [SettingGroup], key: &str) -> Option<&'a SettingRow> {
        groups.iter().flat_map(|g| &g.rows).find(|r| r.key == key)
    }

    /// Every view the admin console can ask for. A view missing here is a view
    /// this file's guarantees are never checked against.
    const VIEWS: &[&str] = &[
        "general",
        "network",
        "transcoder",
        "acquisition",
        "vpn",
    ];

    #[test]
    fn every_row_the_console_offers_is_a_key_the_store_will_keep() {
        let pool = test_pool();
        let s = Settings::load(&pool);
        let known = super::super::keys::defaults();

        let orphans: Vec<String> = VIEWS
            .iter()
            .flat_map(|view| groups(view, &s, &test_config(), "en"))
            .flat_map(|g| g.rows)
            // `value` displays what the server was started with and `action` is a
            // button: neither is a control a person can change, so neither belongs
            // in the store.
            .filter(|r| r.kind != "action" && r.kind != "value")
            .map(|r| r.key)
            .filter(|key| !known.contains_key(key))
            .collect();

        assert!(
            orphans.is_empty(),
            "the console offers a control whose value set_patch throws away, \
             so the save reports success and changes nothing: {orphans:?}"
        );
    }

    #[test]
    fn the_general_view_offers_anonymous_statistics_and_offers_them_on() {
        let pool = test_pool();
        let s = Settings::load(&pool);

        let groups = groups("general", &s, &test_config(), "en");

        let row = find_row(&groups, "anonStats").expect("the privacy group carries the switch");
        assert_eq!(row.kind, "toggle");
        assert_eq!(
            row.value,
            json!(true),
            "on by default, and one switch stops it"
        );
        assert!(row.applied);
    }

    #[test]
    fn the_privacy_group_offers_the_feature_and_the_two_blocks_it_carries() {
        let pool = test_pool();
        let s = Settings::load(&pool);

        let groups = groups("general", &s, &test_config(), "en");

        for key in ["anonStats", "anonStatsUsage", "anonStatsStatistics"] {
            let row = find_row(&groups, key).unwrap_or_else(|| panic!("{key} is not offered"));
            assert_eq!(row.kind, "toggle", "{key}");
            assert_eq!(row.value, json!(true), "{key} starts on");
        }
    }

    #[test]
    fn the_identifier_is_shown_once_it_exists_and_not_before() {
        let pool = test_pool();
        let s = Settings::load(&pool);
        assert!(find_row(&groups("general", &s, &test_config(), "en"), "statsId").is_none());

        s.set_internal(&pool, "statsId", json!("a-minted-id")).unwrap();

        let after = groups("general", &s, &test_config(), "en");
        let shown = find_row(&after, "statsId")
            .expect("the privacy group names the identifier once one exists");
        assert_eq!(shown.kind, "value");
        assert_eq!(shown.value, json!("a-minted-id"));
    }

    #[test]
    fn general_view_overlays_stored_value_and_version() {
        let pool = test_pool();
        let s = Settings::load(&pool);
        s.set_patch(
            &pool,
            std::collections::BTreeMap::from([("serverName".to_string(), json!("MyBox"))]),
        );
        let groups = groups("general", &s, &test_config(), "en");
        assert_eq!(groups.len(), 3);
        assert_eq!(
            find_row(&groups, "serverName").unwrap().value,
            json!("MyBox")
        );
        // Build info is unset in tests, so the row falls back to the crate version.
        let ver = find_row(&groups, "version").unwrap();
        assert_eq!(ver.kind, "value");
        let shown = ver.value.as_str().unwrap();
        assert!(
            shown.starts_with(env!("CARGO_PKG_VERSION")),
            "version row: {shown}"
        );
        assert!(
            shown.contains('('),
            "version row should include a commit: {shown}"
        );
        let intro = find_row(&groups, "introDetection").unwrap();
        assert_eq!(intro.kind, "select");
        assert_eq!(intro.options, vec!["off", "chapters", "fingerprint"]);
    }

    #[test]
    fn no_view_offers_push_configuration_or_leaks_a_stored_credential() {
        let pool = test_pool();
        let s = Settings::load(&pool);
        let p8 = "-----BEGIN PRIVATE KEY-----\nMIGTAgEAMBMGByqGSM49\n-----END PRIVATE KEY-----";
        s.set_patch(
            &pool,
            std::collections::BTreeMap::from([
                ("notifications.apns.keyP8".to_string(), json!(p8)),
                ("notifications.apns.keyId".to_string(), json!("CC53HSPJDR")),
                ("notifications.apns.teamId".to_string(), json!("TEAM123456")),
                (
                    "notifications.fcm.serviceAccount".to_string(),
                    json!("{\"private_key\":\"x\"}"),
                ),
            ]),
        );

        assert!(groups("notifications", &s, &test_config(), "en").is_empty());

        // A credential a fork stored via the API must never come back out of any
        // view, not just the one that used to display them.
        for view in [
            "notifications",
            "general",
            "network",
            "transcoder",
            "acquisition",
            "vpn",
        ] {
            let wire = serde_json::to_string(&groups(view, &s, &test_config(), "en")).unwrap();
            for secret in [
                "BEGIN PRIVATE KEY",
                "MIGTAgEAMBMGByqGSM49",
                "CC53HSPJDR",
                "TEAM123456",
            ] {
                assert!(!wire.contains(secret), "{view} view leaked {secret}");
            }
        }
    }

    #[test]
    fn network_view_offers_smtp_but_never_the_password() {
        let pool = test_pool();
        let s = Settings::load(&pool);
        s.set_patch(
            &pool,
            std::collections::BTreeMap::from([
                ("smtpEnabled".to_string(), json!(true)),
                ("smtpHost".to_string(), json!("mail.example.com")),
                ("smtpPassword".to_string(), json!("s3cr3t")),
            ]),
        );

        let groups = groups("network", &s, &test_config(), "en");
        let password = find_row(&groups, "smtpPassword").unwrap();
        assert_eq!(password.kind, "password");
        assert_eq!(password.configured, Some(true));
        assert!(password.value.is_null());

        let wire = serde_json::to_string(&groups).unwrap();
        assert!(!wire.contains("s3cr3t"));
    }

    #[test]
    fn network_view_public_address_from_port_or_web_url() {
        let pool = test_pool();
        let s = Settings::load(&pool);
        let groups = groups("network", &s, &test_config(), "en");
        assert_eq!(
            find_row(&groups, "publicAddress").unwrap().value,
            json!(":4040")
        );
        assert_eq!(find_row(&groups, "port").unwrap().value, json!("4040"));
        let mut cfg = test_config();
        cfg.web_url = Some("https://kroma.example.com".to_string());
        let groups = super::groups("network", &s, &cfg, "en");
        assert_eq!(
            find_row(&groups, "publicAddress").unwrap().value,
            json!("https://kroma.example.com")
        );
    }

    #[test]
    fn transcoder_view_transcode_dir() {
        let pool = test_pool();
        let s = Settings::load(&pool);
        let groups = groups("transcoder", &s, &test_config(), "en");
        let dir = find_row(&groups, "transcodeDir").unwrap();
        assert_eq!(dir.value, json!("/data/hls"));
        let mc = find_row(&groups, "maxConcurrent").unwrap();
        assert!(mc.options.contains(&"8".to_string()));
        let encoder = find_row(&groups, "hwDevice").unwrap();
        assert_eq!(encoder.value, json!("Auto"));
        assert_eq!(encoder.options.first().map(String::as_str), Some("Auto"));
        assert_eq!(encoder.options.last().map(String::as_str), Some("software"));
    }

    #[test]
    fn acquisition_view_library_options_include_auto() {
        let pool = test_pool();
        let s = Settings::load(&pool);
        let mut cfg = test_config();
        cfg.movies_dirs = vec![PathBuf::from("/media/films")];
        let groups = groups("acquisition", &s, &cfg, "en");
        assert_eq!(groups.len(), 2);
        assert!(find_row(&groups, "acqResolution").is_none());
        assert_eq!(find_row(&groups, "acqStallHours").unwrap().value, json!(72));
        let movie_lib = find_row(&groups, "acqMovieLibrary").unwrap();
        assert_eq!(movie_lib.options.first().map(String::as_str), Some("Auto"));
        assert!(movie_lib.options.contains(&"Films".to_string()));
    }

    #[test]
    fn vpn_view_and_unknown_view() {
        let pool = test_pool();
        let s = Settings::load(&pool);
        let cfg = test_config();
        let vpn = groups("vpn", &s, &cfg, "en");
        assert_eq!(vpn.len(), 1);
        assert!(find_row(&vpn, "vpnKillSwitch").is_some());
        assert!(groups("does-not-exist", &s, &cfg, "en").is_empty());
    }

    #[test]
    fn every_select_that_names_its_options_names_each_one() {
        let pool = test_pool();
        let s = Settings::load(&pool);

        let mismatched: Vec<String> = VIEWS
            .iter()
            .flat_map(|view| groups(view, &s, &test_config(), "en"))
            .flat_map(|g| g.rows)
            .filter(|r| {
                r.option_labels
                    .as_ref()
                    .is_some_and(|l| l.len() != r.options.len())
            })
            .map(|r| r.key)
            .collect();

        assert!(mismatched.is_empty(), "{mismatched:?}");
    }

    #[test]
    fn every_select_of_stored_words_or_sentinels_reads_in_the_readers_language() {
        let pool = test_pool();
        let s = Settings::load(&pool);
        let fr: Vec<SettingGroup> = VIEWS
            .iter()
            .flat_map(|view| groups(view, &s, &test_config(), "fr"))
            .collect();
        let labels = |key: &str| find_row(&fr, key).and_then(|r| r.option_labels.clone());

        let shown = [
            "introDetection",
            "emailDelivery",
            "mediaConcurrency",
            "hwDevice",
            "acqStallHours",
            "acqRssMinutes",
            "acqMovieLibrary",
            "acqSeriesLibrary",
        ]
        .map(|key| labels(key).map(|l| l[0].clone()));

        assert_eq!(
            shown,
            [
                "Désactivée",
                "Manuel",
                "Automatique",
                "Automatique",
                "Jamais",
                "Jamais",
                "Automatique",
                "Automatique",
            ]
            .map(|first| Some(first.to_owned()))
        );
    }

    #[test]
    fn row_builder_shapes_options_and_fields() {
        let r = row(
            "k",
            "Label".to_string(),
            Some("d".to_string()),
            "select",
            &["a", "b"],
            json!(1),
            true,
        );
        assert_eq!(r.key, "k");
        assert_eq!(r.label, "Label");
        assert_eq!(r.desc.as_deref(), Some("d"));
        assert_eq!(r.kind, "select");
        assert_eq!(r.options, vec!["a".to_string(), "b".to_string()]);
        assert!(r.applied);
    }

    #[test]
    fn public_address_and_transcode_dir_helpers() {
        let mut cfg = test_config();
        assert_eq!(public_address(&cfg), ":4040");
        cfg.web_url = Some("https://x.y".to_string());
        assert_eq!(public_address(&cfg), "https://x.y");
        assert_eq!(transcode_dir(&cfg), "/data/hls");
    }
}
