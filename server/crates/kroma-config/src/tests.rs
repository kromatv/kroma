use std::env;
use std::sync::{Mutex, PoisonError};

use super::*;

const KEYS: [&str; 30] = [
    "KROMA_HOST",
    "KROMA_PORT",
    "KROMA_MEDIA_DIRS",
    "KROMA_MOVIES_DIRS",
    "KROMA_SERIES_DIRS",
    "KROMA_DATA_DIR",
    "KROMA_TMDB_API_KEY",
    "KROMA_TMDB_LANGUAGE",
    "KROMA_TMDB_ENRICH",
    "KROMA_DEMO_MEDIA",
    "KROMA_WEB_URL",
    "KROMA_MAIL_RELAY_URL",
    "KROMA_RELEASES_URL",
    "KROMA_UPDATE_DIR",
    "KROMA_SELF_UPDATE_DIR",
    "KROMA_WEB_DIR",
    "KROMA_TRUSTED_PROXIES",
    "KROMA_ALLOWED_ORIGINS",
    "KROMA_HTTPS",
    "KROMA_HTTPS_PORT",
    "KROMA_HTTPS_REDIRECT",
    "KROMA_TLS_SANS",
    "KROMA_INSTALL",
    "KROMA_OIDC_ISSUER",
    "KROMA_OIDC_CLIENT_ID",
    "KROMA_OIDC_CLIENT_SECRET",
    "KROMA_OIDC_LABEL",
    "KROMA_PUBLIC_IP_URL",
    "KROMA_ACME_DIRECTORY",
    "KROMA_BETA_FEATURES",
];

static ENV_LOCK: Mutex<()> = Mutex::new(());

fn reading(vars: &[(&str, &str)]) -> Config {
    let _alone = ENV_LOCK.lock().unwrap_or_else(PoisonError::into_inner);
    for (name, value) in vars {
        assert!(KEYS.contains(name), "{name} is never cleared");
        env::set_var(name, value);
    }
    let config = Config::from_env();
    for name in KEYS {
        env::remove_var(name);
    }
    config
}

fn paths(paths: &[&str]) -> Vec<PathBuf> {
    paths.iter().map(PathBuf::from).collect()
}

const OFF: [&str; 5] = ["0", "false", "no", "off", " off "];

#[test]
fn a_server_told_nothing_runs_on_its_defaults() {
    let config = reading(&[]);

    assert_eq!((config.host.as_str(), config.port), ("0.0.0.0", 4040));
    assert_eq!(config.data_dir, PathBuf::from("./data"));
    assert_eq!(config.tmdb_api_key.as_deref(), Some(BUILTIN_TMDB_API_KEY));
    assert_eq!(config.tmdb_language, "en-US");
    assert!(config.tmdb_enrich);
    assert!(config.demo_media);
    assert_eq!(config.public_ip_url.as_deref(), Some(DEFAULT_PUBLIC_IP_URL));
    assert_eq!(config.install, Install::Unknown);
    assert_eq!(config.sign_in_provider, None);
}

#[test]
fn a_server_told_nothing_names_no_folder_no_address_and_no_certificate() {
    let config = reading(&[]);

    let folders = [config.media_dirs, config.movies_dirs, config.series_dirs];
    assert_eq!(folders, [paths(&[]), paths(&[]), paths(&[])]);
    assert_eq!(
        [config.update_dir, config.self_update_dir, config.web_dir],
        [None, None, None]
    );
    assert_eq!(
        [config.web_url, config.mail_relay_url, config.releases_url],
        [None, None, None]
    );
    assert_eq!([config.https.on, config.https.redirect], [None, None]);
    assert_eq!(config.https.port, None);
    assert_eq!(config.acme_directory, None);
    let lists = [
        config.https.extra_sans,
        config.trusted_proxies,
        config.allowed_origins,
    ];
    assert!(lists.iter().all(Vec::is_empty), "{lists:?}");
}

#[test]
fn the_address_the_folders_and_the_language_are_read() {
    let config = reading(&[
        ("KROMA_HOST", "127.0.0.1"),
        ("KROMA_PORT", "9999"),
        ("KROMA_MEDIA_DIRS", "/a:/b"),
        ("KROMA_MOVIES_DIRS", " /movies ; /films , /more"),
        ("KROMA_SERIES_DIRS", ":/tv:"),
        ("KROMA_DATA_DIR", "/data/root"),
        ("KROMA_UPDATE_DIR", "/updates"),
        ("KROMA_SELF_UPDATE_DIR", "/releases"),
        ("KROMA_TMDB_API_KEY", "  mykey  "),
        ("KROMA_TMDB_LANGUAGE", "fr-FR"),
    ]);

    assert_eq!((config.host.as_str(), config.port), ("127.0.0.1", 9999));
    assert_eq!(config.media_dirs, paths(&["/a", "/b"]));
    assert_eq!(config.movies_dirs, paths(&["/movies", "/films", "/more"]));
    assert_eq!(config.series_dirs, paths(&["/tv"]));
    assert_eq!(config.data_dir, PathBuf::from("/data/root"));
    assert_eq!(config.update_dir, Some("/updates".into()));
    assert_eq!(config.self_update_dir, Some("/releases".into()));
    assert_eq!(config.tmdb_api_key.as_deref(), Some("mykey"));
    assert_eq!(config.tmdb_language, "fr-FR");
}

#[test]
fn an_address_is_kept_without_its_last_slash() {
    let config = reading(&[
        ("KROMA_WEB_URL", "https://kroma.example/"),
        ("KROMA_MAIL_RELAY_URL", " http://127.0.0.1:9/ "),
        ("KROMA_RELEASES_URL", "/"),
        (
            "KROMA_ALLOWED_ORIGINS",
            "https://tv.example/, tauri://localhost ;null",
        ),
        ("KROMA_TRUSTED_PROXIES", "10.0.0.1 10.1.0.0/16"),
    ]);

    assert_eq!(config.web_url.as_deref(), Some("https://kroma.example"));
    assert_eq!(config.mail_relay_url.as_deref(), Some("http://127.0.0.1:9"));
    assert_eq!(config.releases_url, None);
    assert_eq!(
        config.allowed_origins,
        ["https://tv.example", "tauri://localhost", "null"]
    );
    assert_eq!(config.trusted_proxies, ["10.0.0.1", "10.1.0.0/16"]);
}

#[test]
fn a_blank_or_unreadable_variable_leaves_the_default() {
    let config = reading(&[
        ("KROMA_PORT", "not-a-port"),
        ("KROMA_HTTPS_PORT", "70000"),
        ("KROMA_TMDB_API_KEY", "   "),
        ("KROMA_ACME_DIRECTORY", " "),
        ("KROMA_WEB_URL", ""),
        ("KROMA_UPDATE_DIR", " "),
        ("KROMA_TMDB_ENRICH", ""),
    ]);

    assert_eq!((config.port, config.https.port), (4040, None));
    assert_eq!(config.tmdb_api_key.as_deref(), Some(BUILTIN_TMDB_API_KEY));
    assert_eq!([config.acme_directory, config.web_url], [None, None]);
    assert_eq!(config.update_dir, None);
    assert!(config.tmdb_enrich);
}

#[test]
fn a_web_folder_counts_only_when_it_holds_the_web_client() {
    let empty = kroma_testing::temp_dir("webdir-empty");
    let built = kroma_testing::temp_dir("webdir");
    std::fs::write(built.path().join("_shell.html"), b"<html></html>").unwrap();
    let web_dir =
        |dir: &std::path::Path| reading(&[("KROMA_WEB_DIR", dir.to_str().unwrap())]).web_dir;

    assert_eq!(web_dir(empty.path()), None);
    assert_eq!(web_dir(built.path()).as_deref(), Some(built.path()));
}

#[test]
fn a_part_that_is_on_goes_off_only_in_the_words_for_it() {
    for word in OFF {
        let config = reading(&[("KROMA_TMDB_ENRICH", word), ("KROMA_DEMO_MEDIA", word)]);

        assert!(!config.tmdb_enrich && !config.demo_media, "{word}");
    }
    let config = reading(&[
        ("KROMA_TMDB_ENRICH", "yes-please"),
        ("KROMA_DEMO_MEDIA", "1"),
    ]);
    assert!(config.tmdb_enrich && config.demo_media);
}

#[test]
fn beta_features_are_on_for_everyone_only_when_asked() {
    let asked = |word| reading(&[("KROMA_BETA_FEATURES", word)]).beta_features;

    assert!(!reading(&[]).beta_features);
    assert_eq!([asked("1"), asked("0")], [true, false]);
}

#[test]
fn the_https_variables_pin_what_the_stored_setting_would_decide() {
    let config = reading(&[
        ("KROMA_HTTPS", "1"),
        ("KROMA_HTTPS_PORT", "8443"),
        ("KROMA_HTTPS_REDIRECT", "off"),
        ("KROMA_TLS_SANS", "kroma.lan, 192.168.1.10"),
        ("KROMA_ACME_DIRECTORY", "https://ca.example/directory "),
    ]);

    assert_eq!(config.https.on, Some(true));
    assert_eq!(config.https.port, Some(8443));
    assert_eq!(config.https.redirect, Some(false));
    assert_eq!(config.https.extra_sans, ["kroma.lan", "192.168.1.10"]);
    assert_eq!(
        config.acme_directory.as_deref(),
        Some("https://ca.example/directory")
    );
    for word in OFF.into_iter().chain([""]) {
        assert_eq!(
            reading(&[("KROMA_HTTPS", word)]).https.on,
            Some(false),
            "{word}"
        );
    }
}

#[test]
fn an_empty_public_ip_url_never_asks() {
    let asked = |url: &str| reading(&[("KROMA_PUBLIC_IP_URL", url)]).public_ip_url;

    assert_eq!(asked(" "), None);
    assert_eq!(
        asked("https://echo.example ").as_deref(),
        Some("https://echo.example")
    );
}

#[test]
fn the_install_kind_is_only_ever_one_the_packaging_ships() {
    let read = [" Synology ", "docker", "BINARY", "whatever-i-like"]
        .map(|kind| reading(&[("KROMA_INSTALL", kind)]).install.as_str());

    assert_eq!(read, ["synology", "docker", "binary", "unknown"]);
    assert_eq!(Config::default().install, Install::Unknown);
}

#[test]
fn a_sign_in_provider_needs_both_its_issuer_and_its_client_id() {
    let issuer = ("KROMA_OIDC_ISSUER", " https://id.example/ ");
    let client = ("KROMA_OIDC_CLIENT_ID", "kroma");

    let complete = reading(&[issuer, client, ("KROMA_OIDC_LABEL", "Home")]);

    assert_eq!(
        complete.sign_in_provider,
        Some(ProviderEnv {
            issuer: "https://id.example/".into(),
            client_id: "kroma".into(),
            client_secret: String::new(),
            label: "Home".into(),
        })
    );
    assert_eq!(reading(&[issuer]).sign_in_provider, None);
    assert_eq!(reading(&[client]).sign_in_provider, None);
}

fn at(host: &str, port: u16) -> Config {
    Config {
        host: host.into(),
        port,
        data_dir: "/var/lib/kroma".into(),
        ..Config::default()
    }
}

#[test]
fn a_host_that_is_no_address_binds_every_interface() {
    let bound = |host: &str, port: u16| at(host, port).socket_addr().to_string();

    assert_eq!(bound("127.0.0.1", 8080), "127.0.0.1:8080");
    assert_eq!(bound("::1", 4040), "[::1]:4040");
    assert_eq!(bound("not-an-ip", 1234), "0.0.0.0:1234");
}

#[test]
fn the_database_the_logs_and_the_certificate_live_in_the_data_folder() {
    let config = at("0.0.0.0", 4040);

    assert_eq!(config.db_path(), PathBuf::from("/var/lib/kroma/kroma.db"));
    assert_eq!(config.logs_dir(), PathBuf::from("/var/lib/kroma/logs"));
    assert_eq!(config.tls_dir(), PathBuf::from("/var/lib/kroma/tls"));
}
