use serde_json::json;

use super::{Choice, Page, SettingGroup, SettingRow};
use crate::config::Config;
use crate::services::settings::{
    build_info, email_delivery, encoder, library_defs, ratings_country, tmdb_language,
    EmailDelivery, PLAYED_THRESHOLD_KEY, RESUME_THRESHOLD_KEY,
};
use crate::services::{direct, updates};

const AUTO: &str = "admin.optionAuto";
const NEVER: &str = "admin.optionNever";

const INTRO_DETECTION: [Choice; 3] = [
    ("off", "admin.introDetectionOff"),
    ("chapters", "admin.introDetectionChapters"),
    ("fingerprint", "admin.introDetectionFingerprint"),
];

pub(super) fn general(page: &Page) -> Vec<SettingGroup> {
    vec![
        page.group("serverIdentity", identity(page)),
        page.group("preferences", preferences(page)),
        page.group("privacy", privacy(page)),
    ]
}

fn identity(page: &Page) -> Vec<SettingRow> {
    let build = build_info();
    let version = format!("{} ({} · {})", build.version, build.commit, build.built);
    vec![
        page.text("serverName"),
        tmdb_language::row(page),
        ratings_country::row(page),
        page.shown("version", version),
    ]
}

fn preferences(page: &Page) -> Vec<SettingRow> {
    let channel = json!(updates::channel(page.settings));
    vec![
        page.toggle("watchAutoScan"),
        page.toggle("autoUpdate"),
        SettingRow {
            value: channel,
            ..page.select("updateChannel", ["Stable", "Canary"])
        },
        page.toggle("showRecentHome"),
        page.toggle("publicUserList"),
        page.toggle("themeSongs"),
        page.choice("introDetection", &INTRO_DETECTION),
        page.percentage(RESUME_THRESHOLD_KEY, &["0", "2", "5", "10", "15"]),
        page.percentage(PLAYED_THRESHOLD_KEY, &["75", "80", "85", "90", "95"]),
    ]
}

// The identifier is shown only once it exists, because a server that has never
// reported has nothing minted and nothing to erase. Seeing it is what lets an
// operator have that row deleted.
fn privacy(page: &Page) -> Vec<SettingRow> {
    let toggles =
        ["anonStats", "anonStatsUsage", "anonStatsStatistics"].map(|key| page.toggle(key));
    let id = page.settings.get_str("statsId", "");
    let minted = (!id.trim().is_empty()).then(|| page.shown("statsId", id));
    toggles.into_iter().chain(minted).collect()
}

pub(super) fn network(page: &Page, config: &Config) -> Vec<SettingGroup> {
    vec![
        page.group("portsDiscovery", ports(page, config)),
        page.group("email", email(page)),
    ]
}

fn ports(page: &Page, config: &Config) -> Vec<SettingRow> {
    let port = config.port.to_string();
    let address = config.web_url.clone().unwrap_or_else(|| format!(":{port}"));
    vec![
        page.shown("publicAddress", address),
        page.shown("port", port),
        page.toggle("localDiscovery"),
        page.text("localNetworks"),
        page.toggle(direct::ENABLED_KEY),
        page.toggle("httpsEnabled"),
        page.text("httpsPort"),
        page.toggle("httpsRedirect"),
    ]
}

fn email(page: &Page) -> Vec<SettingRow> {
    let delivery = json!(email_delivery(page.settings).as_str());
    vec![
        SettingRow {
            value: delivery,
            ..page.choice("emailDelivery", &EmailDelivery::CHOICES)
        },
        page.text("smtpHost"),
        page.text("smtpPort"),
        page.text("smtpUsername"),
        page.text("smtpFrom"),
        page.password("smtpPassword"),
        page.action("smtpTest"),
        page.action("relayTest"),
    ]
}

pub(super) fn transcoder(page: &Page, config: &Config) -> Vec<SettingGroup> {
    let concurrency = ["0", "1", "2", "3", "4", "6", "8", "12", "16"];
    let folder = config.data_dir.join("hls").to_string_lossy().into_owned();
    vec![page.group(
        "qualityPerf",
        vec![
            page.select("maxConcurrent", ["2", "4", "8", "12", "16", "24", "32"]),
            page.select("mediaConcurrency", concurrency)
                .naming("0", page.t(AUTO)),
            encoder::row(page),
            page.shown("transcodeDir", folder),
        ],
    )]
}

pub(super) fn acquisition(page: &Page, config: &Config) -> Vec<SettingGroup> {
    let rate = |key: &str| SettingRow {
        desc: Some(page.t("admin.rqbitRateHint")),
        ..page.text(key)
    };
    let engine = vec![
        page.text("rqbitPort"),
        rate("rqbitDownKbps"),
        rate("rqbitUpKbps"),
    ];
    vec![
        page.group("acqGeneral", downloads(page, config)),
        page.group("acqEngine", engine),
    ]
}

fn downloads(page: &Page, config: &Config) -> Vec<SettingRow> {
    let stall_hours = ["0", "12", "24", "48", "72", "168"];
    let rss_minutes = ["0", "15", "30", "60", "120"];
    let never = page.t(NEVER);
    let names = |kind: &str| library_names(page, config, kind);
    vec![
        page.toggle("acqEnabled"),
        page.toggle("acqAutoApprove"),
        page.toggle("acqDeleteAfterImport"),
        page.toggle("acqReplaceOnUpgrade"),
        page.text("downloadFolders"),
        page.text("acqRecycleBin"),
        page.select("acqRecycleDays", ["1", "7", "14", "30", "90"]),
        page.select("acqStallHours", stall_hours)
            .naming("0", never.clone()),
        page.select("acqRssMinutes", rss_minutes).naming("0", never),
        library(page, "acqMovieLibrary", &names("movies")),
        library(page, "acqSeriesLibrary", &names("shows")),
    ]
}

/// "Auto" is the first library of the matching kind.
fn library(page: &Page, key: &str, names: &[String]) -> SettingRow {
    let options = std::iter::once("Auto").chain(names.iter().map(String::as_str));
    page.select(key, options).naming("Auto", page.t(AUTO))
}

fn library_names(page: &Page, config: &Config, kind: &str) -> Vec<String> {
    library_defs(page.settings, config)
        .unwrap_or_default()
        .into_iter()
        .filter(|library| library.kind == kind || library.kind.is_empty())
        .map(|library| library.name)
        .collect()
}

pub(super) fn vpn(page: &Page) -> Vec<SettingGroup> {
    vec![page.group(
        "acqVpn",
        vec![
            page.toggle("vpnKillSwitch"),
            page.text("vpnCheckUrl"),
            page.row("acqIndexersUseVpn", "vpnRouteIndexers", "toggle"),
            page.row("acqFlaresolverrUrl", "acqFlaresolverr", "text"),
        ],
    )]
}
