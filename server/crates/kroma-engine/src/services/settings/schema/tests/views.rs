use serde_json::json;

use super::Console;

#[test]
fn both_download_rates_share_one_hint() {
    let console = Console::new();

    let hint = console.row("rqbitDownKbps").desc;

    assert!(
        hint.as_ref()
            .is_some_and(|hint| !hint.starts_with("admin."))
    );
    assert_eq!(console.row("rqbitUpKbps").desc, hint);
}

#[test]
fn the_privacy_group_offers_the_statistics_and_the_two_blocks_they_carry_all_on() {
    let console = Console::new();

    for key in ["anonStats", "anonStatsUsage", "anonStatsStatistics"] {
        let row = console.row(key);

        assert_eq!(row.kind, "toggle", "{key}");
        assert_eq!(row.value, json!(true), "{key} starts on");
        assert!(row.applied);
    }
}

#[test]
fn the_identifier_is_shown_once_it_exists_and_not_before() {
    let console = Console::new();
    assert!(console.find("statsId").is_none());

    let minted = json!("a-minted-id");
    console
        .settings
        .set_internal(&console.pool, "statsId", minted.clone())
        .unwrap();

    let shown = console.row("statsId");
    assert_eq!((shown.kind, shown.value), ("value", minted));
}

#[test]
fn general_view_overlays_stored_value_and_version() {
    let console = Console::new();
    console.save([("serverName", json!("MyBox"))]);

    assert_eq!(console.view("general").len(), 3);
    assert_eq!(console.row("serverName").value, json!("MyBox"));
    // Build info is unset in tests, so the row falls back to the crate version.
    let version = console.row("version");
    assert_eq!(version.kind, "value");
    assert_eq!(
        version.value,
        json!(concat!(env!("CARGO_PKG_VERSION"), " (unknown · unknown)"))
    );
    assert_eq!(console.row("updateChannel").value, json!("Stable"));
}

#[test]
fn network_view_offers_smtp_but_never_the_password() {
    let console = Console::new();
    assert_eq!(console.row("smtpPassword").configured, Some(false));

    console.save([
        ("smtpEnabled", json!(true)),
        ("smtpHost", json!("mail.example.com")),
        ("smtpPassword", json!("s3cr3t")),
    ]);

    let password = console.row("smtpPassword");
    assert_eq!(
        (password.kind, password.configured),
        ("password", Some(true))
    );
    assert!(password.value.is_null());
    assert_eq!(console.row("emailDelivery").value, json!("smtp"));
    let wire = serde_json::to_string(&console.view("network")).unwrap();
    assert!(!wire.contains("s3cr3t"));
}

#[test]
fn network_view_public_address_from_port_or_web_url() {
    let mut console = Console::new();
    assert_eq!(console.row("publicAddress").value, json!(":4040"));
    assert_eq!(console.row("port").value, json!("4040"));

    console.config.web_url = Some("https://kroma.example.com".to_string());

    assert_eq!(
        console.row("publicAddress").value,
        json!("https://kroma.example.com")
    );
}

#[test]
fn transcoder_view_transcode_dir() {
    let console = Console::new();

    let encoder = console.row("hwDevice");

    assert_eq!(console.row("transcodeDir").value, json!("/data/hls"));
    assert!(
        console
            .row("maxConcurrent")
            .options
            .contains(&"8".to_string())
    );
    assert_eq!(encoder.value, json!("Auto"));
    assert_eq!(encoder.options.first().map(String::as_str), Some("Auto"));
    assert_eq!(encoder.options.last().map(String::as_str), Some("software"));
}

#[test]
fn an_import_goes_to_the_first_library_of_its_kind_or_to_one_by_name() {
    let console = Console::new();

    assert_eq!(console.view("acquisition").len(), 2);
    assert_eq!(console.row("acqStallHours").value, json!(72));
    assert_eq!(console.row("acqMovieLibrary").options, ["Auto", "Films"]);
    assert_eq!(console.row("acqSeriesLibrary").options, ["Auto", "Séries"]);
}

#[test]
fn vpn_view_and_unknown_view() {
    let console = Console::new();

    let vpn = console.view("vpn");

    assert_eq!(vpn.len(), 1);
    assert_eq!(
        vpn[0]
            .rows
            .iter()
            .map(|row| row.key.as_str())
            .collect::<Vec<_>>(),
        [
            "vpnKillSwitch",
            "vpnCheckUrl",
            "acqIndexersUseVpn",
            "acqFlaresolverrUrl"
        ]
    );
    assert!(console.view("does-not-exist").is_empty());
}

#[test]
fn both_thresholds_offer_their_own_percentages() {
    let console = Console::new();

    assert_eq!(
        console.row("resumeThreshold").options,
        ["0", "2", "5", "10", "15"]
    );
    assert_eq!(
        console.row("playedThreshold").options,
        ["75", "80", "85", "90", "95"]
    );
}
