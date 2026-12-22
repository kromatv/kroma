//! Runtime configuration, sourced entirely from environment variables with
//! sensible defaults so the server runs out-of-the-box.

use std::env;
use std::net::{IpAddr, SocketAddr};
use std::path::PathBuf;

const DEFAULT_PUBLIC_IP_URL: &str = "https://api.ipify.org";

// Public app key, safe to commit; KROMA_TMDB_API_KEY overrides it per install.
const BUILTIN_TMDB_API_KEY: &str = "eyJhbGciOiJIUzI1NiJ9.eyJhdWQiOiJiYjI2M2YzMGNlNGY5MjJjYzkxODAwMTc4NzIyYmQ2ZiIsIm5iZiI6MTU1NTQyMzg5MS4yNDg5OTk4LCJzdWIiOiI1Y2I1ZTI5MzBlMGEyNjZiOWJlZDJjNTEiLCJzY29wZXMiOlsiYXBpX3JlYWQiXSwidmVyc2lvbiI6MX0.n7C78ISAFNtk1To3rCSqwdGcM2c72jPslotoU3UCtxc";

/// Resolved server configuration. `from_env` is the only real constructor; the
/// derived `Default` exists so tests can build a stub with `..Default::default()`.
#[derive(Debug, Clone, Default)]
pub struct Config {
    pub host: String,
    pub port: u16,
    pub media_dirs: Vec<PathBuf>,
    pub movies_dirs: Vec<PathBuf>,
    pub series_dirs: Vec<PathBuf>,
    pub data_dir: PathBuf,
    pub tmdb_api_key: Option<String>,
    pub tmdb_language: String,
    pub tmdb_enrich: bool,
    /// Write the demo library to `<data>/demo-media` when nothing else is
    /// configured, so a first look has files it can actually play. `0` leaves the
    /// demo as rows with no bytes behind them.
    pub demo_media: bool,
    pub web_url: Option<String>,
    /// The mail relay this server enrols mailboxes with and spends their grants
    /// at. `None` is kroma.tv's; an operator running their own copy of the
    /// Worker names it here.
    pub mail_relay_url: Option<String>,
    /// The release feed the update check reads. `None` is the project's own on
    /// GitHub; a fork, or a test, names another.
    pub releases_url: Option<String>,
    /// Private directory shared with the separately supervised host updater.
    pub update_dir: Option<PathBuf>,
    /// Where the Synology package keeps the server payloads the server
    /// downloads for itself. The package's service script starts the newest.
    pub self_update_dir: Option<PathBuf>,
    pub web_dir: Option<PathBuf>,
    // Every `*_override` is `None` = defer to the stored admin setting, `Some` =
    // env pins it and wins over the toggle.
    pub https_override: Option<bool>,
    pub https_port_override: Option<u16>,
    pub tls_extra_sans: Vec<String>,
    // Only takes effect once HTTPS is actually running, and the cert-download
    // route stays on plain HTTP so a device can bootstrap trust first.
    pub https_redirect_override: Option<bool>,
    /// Peers whose `X-Forwarded-For` / `CF-Connecting-IP` may be believed:
    /// bare addresses or IPv4 CIDRs. Loopback is always trusted, which covers a
    /// proxy on the same host and is why this is empty by default.
    ///
    /// It exists for the proxy that is NOT on loopback: another container, or
    /// another machine. Without it the header is discarded and every request
    /// arrives wearing the proxy's own address, so the server cannot tell two
    /// clients apart at all: nearby pairing sees one network holding everyone,
    /// and the login guard counts the whole world as one address. Naming the
    /// proxy is what lets it see through it.
    ///
    /// Never widen this to a range clients live in. Whoever matches it can
    /// claim to be anyone.
    pub trusted_proxies: Vec<String>,
    /// Browser origins allowed to read this server's answers, on top of the
    /// ones every install trusts: this machine, this network, and a shell
    /// loaded off the device it runs on.
    ///
    /// Naming an origin lets any page served from it act as a client of this
    /// server, so name only origins you publish yourself.
    pub allowed_origins: Vec<String>,
    /// An echo answering with the caller's public IPv4 as plain text, which is
    /// how the server tells a client leaving through the same router. `None`
    /// never asks.
    pub public_ip_url: Option<String>,
    /// The ACME directory of the authority that signs a certificate for this
    /// server's public address. `None` is Let's Encrypt.
    pub acme_directory: Option<String>,
    /// How this server was installed. Reported with the anonymous statistics
    /// and nowhere else.
    pub install: Install,
    /// A sign-in provider the environment names, for an operator who keeps the
    /// setup in a compose file. `None` unless both the issuer and the client id
    /// are set.
    pub sign_in_provider: Option<ProviderEnv>,
}

/// The `KROMA_OIDC_*` variables: an OpenID Connect provider's address and this
/// server's registration there.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct ProviderEnv {
    pub issuer: String,
    pub client_id: String,
    /// Empty for a public client.
    pub client_secret: String,
    /// What the sign-in button says. Empty leaves the default.
    pub label: String,
}

impl ProviderEnv {
    fn from_env() -> Option<Self> {
        let read = |key: &str| env::var(key).unwrap_or_default().trim().to_string();
        let provider = ProviderEnv {
            issuer: read("KROMA_OIDC_ISSUER"),
            client_id: read("KROMA_OIDC_CLIENT_ID"),
            client_secret: read("KROMA_OIDC_CLIENT_SECRET"),
            label: read("KROMA_OIDC_LABEL"),
        };
        (!provider.issuer.is_empty() && !provider.client_id.is_empty()).then_some(provider)
    }
}

/// How a server got onto the box, as its packaging declares in `KROMA_INSTALL`.
/// A closed set rather than a string, so a `Config` built any way at all still
/// names one of these.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub enum Install {
    #[default]
    Unknown,
    Docker,
    Synology,
    Binary,
}

impl Install {
    /// The spelling that goes on the wire and into the packaging's env var.
    pub fn as_str(self) -> &'static str {
        match self {
            Install::Unknown => "unknown",
            Install::Docker => "docker",
            Install::Synology => "synology",
            Install::Binary => "binary",
        }
    }

    fn parse(raw: &str) -> Self {
        match raw.trim().to_ascii_lowercase().as_str() {
            "docker" => Install::Docker,
            "synology" => Install::Synology,
            "binary" => Install::Binary,
            _ => Install::Unknown,
        }
    }
}

impl Config {
    /// Build configuration from the process environment.
    pub fn from_env() -> Self {
        let host = env::var("KROMA_HOST").unwrap_or_else(|_| "0.0.0.0".to_string());

        let port = env::var("KROMA_PORT")
            .ok()
            .and_then(|p| p.parse::<u16>().ok())
            .unwrap_or(4040);

        let media_dirs = env::var("KROMA_MEDIA_DIRS")
            .ok()
            .map(|raw| parse_dir_list(&raw))
            .unwrap_or_default();

        let movies_dirs = env::var("KROMA_MOVIES_DIRS")
            .ok()
            .map(|raw| parse_dir_list(&raw))
            .unwrap_or_default();

        let series_dirs = env::var("KROMA_SERIES_DIRS")
            .ok()
            .map(|raw| parse_dir_list(&raw))
            .unwrap_or_default();

        let data_dir = env::var("KROMA_DATA_DIR")
            .map(PathBuf::from)
            .unwrap_or_else(|_| PathBuf::from("./data"));

        let tmdb_api_key = env::var("KROMA_TMDB_API_KEY")
            .ok()
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty())
            .or_else(|| {
                let builtin = BUILTIN_TMDB_API_KEY.trim();
                (!builtin.is_empty()).then(|| builtin.to_string())
            });

        let tmdb_language = env::var("KROMA_TMDB_LANGUAGE").unwrap_or_else(|_| "en-US".to_string());

        let tmdb_enrich = env::var("KROMA_TMDB_ENRICH")
            .map(|v| !matches!(v.trim(), "0" | "false" | "no" | "off"))
            .unwrap_or(true);

        let demo_media = env::var("KROMA_DEMO_MEDIA")
            .map(|v| !matches!(v.trim(), "0" | "false" | "no" | "off"))
            .unwrap_or(true);

        let web_url = env::var("KROMA_WEB_URL")
            .ok()
            .map(|s| s.trim().trim_end_matches('/').to_string())
            .filter(|s| !s.is_empty());

        let mail_relay_url = env::var("KROMA_MAIL_RELAY_URL")
            .ok()
            .map(|s| s.trim().trim_end_matches('/').to_string())
            .filter(|s| !s.is_empty());

        let releases_url = env::var("KROMA_RELEASES_URL")
            .ok()
            .map(|s| s.trim().trim_end_matches('/').to_string())
            .filter(|s| !s.is_empty());

        let web_dir = env::var("KROMA_WEB_DIR")
            .ok()
            .map(|s| PathBuf::from(s.trim()))
            .filter(|p| !p.as_os_str().is_empty() && p.join("_shell.html").is_file());

        let update_dir = env::var("KROMA_UPDATE_DIR")
            .ok()
            .filter(|s| !s.trim().is_empty())
            .map(PathBuf::from);

        let self_update_dir = env::var("KROMA_SELF_UPDATE_DIR")
            .ok()
            .filter(|s| !s.trim().is_empty())
            .map(PathBuf::from);

        let https_override = env::var("KROMA_HTTPS")
            .ok()
            .map(|v| !matches!(v.trim(), "0" | "false" | "no" | "off" | ""));

        let https_port_override = env::var("KROMA_HTTPS_PORT")
            .ok()
            .and_then(|p| p.trim().parse::<u16>().ok());

        let trusted_proxies = env::var("KROMA_TRUSTED_PROXIES")
            .ok()
            .map(|raw| parse_csv_list(&raw))
            .unwrap_or_default();

        let allowed_origins = env::var("KROMA_ALLOWED_ORIGINS")
            .ok()
            .map(|raw| {
                parse_csv_list(&raw)
                    .into_iter()
                    .map(|origin| origin.trim_end_matches('/').to_string())
                    .collect()
            })
            .unwrap_or_default();

        let public_ip_url = match env::var("KROMA_PUBLIC_IP_URL") {
            Ok(raw) => Some(raw.trim().to_string()).filter(|url| !url.is_empty()),
            Err(_) => Some(DEFAULT_PUBLIC_IP_URL.to_string()),
        };

        let acme_directory = env::var("KROMA_ACME_DIRECTORY")
            .ok()
            .map(|raw| raw.trim().to_string())
            .filter(|url| !url.is_empty());

        let tls_extra_sans = env::var("KROMA_TLS_SANS")
            .ok()
            .map(|raw| parse_csv_list(&raw))
            .unwrap_or_default();

        let https_redirect_override = env::var("KROMA_HTTPS_REDIRECT")
            .ok()
            .map(|v| !matches!(v.trim(), "0" | "false" | "no" | "off" | ""));

        let install = env::var("KROMA_INSTALL")
            .as_deref()
            .map(Install::parse)
            .unwrap_or_default();

        Config {
            host,
            port,
            media_dirs,
            movies_dirs,
            series_dirs,
            data_dir,
            tmdb_api_key,
            tmdb_language,
            tmdb_enrich,
            demo_media,
            web_url,
            mail_relay_url,
            releases_url,
            update_dir,
            self_update_dir,
            web_dir,
            https_override,
            https_port_override,
            tls_extra_sans,
            https_redirect_override,
            trusted_proxies,
            allowed_origins,
            public_ip_url,
            acme_directory,
            install,
            sign_in_provider: ProviderEnv::from_env(),
        }
    }

    /// Directory holding the auto-generated TLS certificate + key.
    pub fn tls_dir(&self) -> PathBuf {
        self.data_dir.join("tls")
    }

    /// The socket address to bind. Falls back to `0.0.0.0` if the host string
    /// does not parse as an IP.
    pub fn socket_addr(&self) -> SocketAddr {
        let ip: IpAddr = self.host.parse().unwrap_or_else(|_| {
            tracing::warn!(host = %self.host, "KROMA_HOST is not a valid IP; binding 0.0.0.0");
            IpAddr::from([0, 0, 0, 0])
        });
        SocketAddr::new(ip, self.port)
    }

    /// Path to the SQLite database file.
    pub fn db_path(&self) -> PathBuf {
        self.data_dir.join("kroma.db")
    }

    /// Directory for rolling log files.
    pub fn logs_dir(&self) -> PathBuf {
        self.data_dir.join("logs")
    }
}

fn parse_csv_list(raw: &str) -> Vec<String> {
    raw.split([',', ' ', ';'])
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_string)
        .collect()
}

// Also accepts `;`/`,` on top of the native `:` on Unix, since NAS install
// wizards commonly show semicolon-separated examples.
fn parse_dir_list(raw: &str) -> Vec<PathBuf> {
    let seps: &[char] = if cfg!(windows) {
        &[';', ',']
    } else {
        &[':', ';', ',']
    };
    raw.split(seps)
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(PathBuf::from)
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::Mutex;

    #[test]
    fn parse_dir_list_splits_and_trims() {
        assert_eq!(
            parse_dir_list("/a:/b:/c"),
            vec![
                PathBuf::from("/a"),
                PathBuf::from("/b"),
                PathBuf::from("/c")
            ]
        );
        assert_eq!(
            parse_dir_list("/a ; /b , /c"),
            vec![
                PathBuf::from("/a"),
                PathBuf::from("/b"),
                PathBuf::from("/c")
            ]
        );
    }

    #[test]
    fn parse_dir_list_drops_empty_and_whitespace_entries() {
        assert!(parse_dir_list("").is_empty());
        assert!(parse_dir_list("   ").is_empty());
        assert!(parse_dir_list(":::").is_empty());
        assert_eq!(parse_dir_list(":/only:"), vec![PathBuf::from("/only")]);
    }

    fn cfg_with(host: &str, port: u16, data_dir: &str) -> Config {
        Config {
            host: host.into(),
            port,
            data_dir: PathBuf::from(data_dir),
            tmdb_language: "en-US".into(),
            tmdb_enrich: true,
            ..Default::default()
        }
    }

    #[test]
    fn the_tls_material_lives_under_the_data_dir() {
        assert_eq!(
            cfg_with("0.0.0.0", 4040, "/var/lib/kroma").tls_dir(),
            PathBuf::from("/var/lib/kroma/tls")
        );
    }

    #[test]
    fn socket_addr_parses_ipv4_ipv6_and_falls_back() {
        assert_eq!(
            cfg_with("127.0.0.1", 8080, "./data").socket_addr(),
            "127.0.0.1:8080".parse().unwrap()
        );
        assert_eq!(
            cfg_with("::1", 4040, "./data").socket_addr(),
            "[::1]:4040".parse().unwrap()
        );
        assert_eq!(
            cfg_with("not-an-ip", 1234, "./data").socket_addr(),
            "0.0.0.0:1234".parse().unwrap()
        );
    }

    #[test]
    fn db_and_logs_paths_hang_off_the_data_dir() {
        let c = cfg_with("0.0.0.0", 4040, "/var/lib/kroma");
        assert_eq!(c.db_path(), PathBuf::from("/var/lib/kroma/kroma.db"));
        assert_eq!(c.logs_dir(), PathBuf::from("/var/lib/kroma/logs"));
    }

    const KEYS: &[&str] = &[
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
    ];

    static ENV_LOCK: Mutex<()> = Mutex::new(());

    // Recovers from a prior panicked holder so one failing assertion doesn't
    // cascade into "poisoned" failures for the rest.
    fn env_guard() -> std::sync::MutexGuard<'static, ()> {
        ENV_LOCK.lock().unwrap_or_else(|e| e.into_inner())
    }

    fn clear_env() {
        for k in KEYS {
            env::remove_var(k);
        }
    }

    #[test]
    fn the_install_kind_is_only_ever_one_the_packaging_ships() {
        let _g = env_guard();
        clear_env();

        env::set_var("KROMA_INSTALL", " Synology ");
        assert_eq!(Config::from_env().install, Install::Synology);

        env::set_var("KROMA_INSTALL", "whatever-i-like");
        assert_eq!(Config::from_env().install, Install::Unknown);

        clear_env();
        assert_eq!(Config::default().install, Install::Unknown);
        assert_eq!(Install::default().as_str(), "unknown");
    }

    #[test]
    fn a_sign_in_provider_needs_both_its_issuer_and_its_client_id() {
        let _g = env_guard();
        clear_env();
        assert_eq!(Config::from_env().sign_in_provider, None);

        env::set_var("KROMA_OIDC_ISSUER", " https://id.example/ ");
        assert_eq!(Config::from_env().sign_in_provider, None);

        env::set_var("KROMA_OIDC_CLIENT_ID", "kroma");
        env::set_var("KROMA_OIDC_LABEL", "Home");
        assert_eq!(
            Config::from_env().sign_in_provider,
            Some(ProviderEnv {
                issuer: "https://id.example/".into(),
                client_id: "kroma".into(),
                client_secret: String::new(),
                label: "Home".into(),
            })
        );

        clear_env();
    }

    #[test]
    fn from_env_uses_defaults_when_unset() {
        let _g = env_guard();
        clear_env();

        let c = Config::from_env();
        assert_eq!(c.host, "0.0.0.0");
        assert_eq!(c.port, 4040);
        assert!(c.media_dirs.is_empty());
        assert!(c.movies_dirs.is_empty());
        assert!(c.series_dirs.is_empty());
        assert_eq!(c.data_dir, PathBuf::from("./data"));
        assert_eq!(c.tmdb_api_key.as_deref(), Some(BUILTIN_TMDB_API_KEY));
        assert_eq!(c.tmdb_language, "en-US");
        assert!(c.tmdb_enrich);
        assert!(c.web_url.is_none());
        assert!(c.web_dir.is_none());
        assert!(c.trusted_proxies.is_empty());
        assert!(c.allowed_origins.is_empty());
        assert!(c.https_override.is_none());
        assert!(c.https_port_override.is_none());
        assert!(c.https_redirect_override.is_none());
        assert_eq!(c.install, Install::Unknown);
        assert!(c.tls_extra_sans.is_empty());
        assert_eq!(c.public_ip_url.as_deref(), Some(DEFAULT_PUBLIC_IP_URL));
        assert_eq!(c.acme_directory, None);

        clear_env();
    }

    #[test]
    fn an_empty_public_ip_url_never_asks() {
        let _g = env_guard();
        clear_env();

        env::set_var("KROMA_PUBLIC_IP_URL", " ");
        let silent = Config::from_env().public_ip_url;
        env::set_var("KROMA_PUBLIC_IP_URL", "https://echo.example ");
        let named = Config::from_env().public_ip_url;

        assert_eq!(silent, None);
        assert_eq!(named.as_deref(), Some("https://echo.example"));
        clear_env();
    }

    #[test]
    fn a_blank_certificate_authority_is_none_named() {
        let _g = env_guard();
        clear_env();

        env::set_var("KROMA_ACME_DIRECTORY", " ");
        let blank = Config::from_env().acme_directory;
        env::set_var("KROMA_ACME_DIRECTORY", "https://ca.example/directory ");
        let named = Config::from_env().acme_directory;

        assert_eq!(blank, None);
        assert_eq!(named.as_deref(), Some("https://ca.example/directory"));
        clear_env();
    }

    #[test]
    fn the_tls_vars_pin_what_the_stored_setting_would_otherwise_decide() {
        let _g = env_guard();
        clear_env();

        env::set_var("KROMA_HTTPS", "1");
        env::set_var("KROMA_HTTPS_PORT", "8443");
        env::set_var("KROMA_HTTPS_REDIRECT", "off");
        env::set_var("KROMA_TLS_SANS", "kroma.lan, 192.168.1.10");

        let c = Config::from_env();
        assert_eq!(c.https_override, Some(true));
        assert_eq!(c.https_port_override, Some(8443));
        assert_eq!(c.https_redirect_override, Some(false));
        assert_eq!(c.tls_extra_sans, vec!["kroma.lan", "192.168.1.10"]);

        for off in ["0", "false", "no", "off", ""] {
            env::set_var("KROMA_HTTPS", off);
            assert_eq!(
                Config::from_env().https_override,
                Some(false),
                "{off} should pin HTTPS off"
            );
        }
        env::set_var("KROMA_HTTPS_PORT", "not-a-port");
        assert!(Config::from_env().https_port_override.is_none());

        clear_env();
    }

    #[test]
    fn allowed_origins_are_split_and_stripped_of_a_trailing_slash() {
        let _g = env_guard();
        clear_env();

        env::set_var(
            "KROMA_ALLOWED_ORIGINS",
            "https://tv.example/, tauri://localhost ;null",
        );
        assert_eq!(
            Config::from_env().allowed_origins,
            vec!["https://tv.example", "tauri://localhost", "null"]
        );

        clear_env();
    }

    #[test]
    fn from_env_reads_and_normalizes_every_var() {
        let _g = env_guard();
        clear_env();

        // A web dir counts only when it holds `_shell.html`.
        let web = kroma_testing::temp_dir("webdir");
        std::fs::write(web.path().join("_shell.html"), b"<html></html>").unwrap();

        env::set_var("KROMA_HOST", "127.0.0.1");
        env::set_var("KROMA_PORT", "9999");
        env::set_var("KROMA_MEDIA_DIRS", "/a:/b");
        env::set_var("KROMA_MOVIES_DIRS", "/movies");
        env::set_var("KROMA_SERIES_DIRS", "/tv;/tv2");
        env::set_var("KROMA_DATA_DIR", "/data/root");
        env::set_var("KROMA_TMDB_API_KEY", "  mykey  ");
        env::set_var("KROMA_TMDB_LANGUAGE", "fr-FR");
        env::set_var("KROMA_TMDB_ENRICH", "0");
        env::set_var("KROMA_WEB_URL", "https://kroma.example/");
        env::set_var("KROMA_MAIL_RELAY_URL", "http://127.0.0.1:9/");
        env::set_var("KROMA_RELEASES_URL", "http://127.0.0.1:8/releases/");
        env::set_var("KROMA_SELF_UPDATE_DIR", "/var/packages/kroma/var/releases");
        env::set_var("KROMA_WEB_DIR", web.path().to_str().unwrap());

        let c = Config::from_env();
        assert_eq!(c.host, "127.0.0.1");
        assert_eq!(c.port, 9999);
        assert_eq!(c.media_dirs, vec![PathBuf::from("/a"), PathBuf::from("/b")]);
        assert_eq!(c.movies_dirs, vec![PathBuf::from("/movies")]);
        assert_eq!(
            c.series_dirs,
            vec![PathBuf::from("/tv"), PathBuf::from("/tv2")]
        );
        assert_eq!(c.data_dir, PathBuf::from("/data/root"));
        assert_eq!(c.tmdb_api_key.as_deref(), Some("mykey"));
        assert_eq!(c.tmdb_language, "fr-FR");
        assert!(!c.tmdb_enrich);
        assert_eq!(c.web_url.as_deref(), Some("https://kroma.example"));
        assert_eq!(c.mail_relay_url.as_deref(), Some("http://127.0.0.1:9"));
        assert_eq!(
            c.releases_url.as_deref(),
            Some("http://127.0.0.1:8/releases")
        );
        assert_eq!(
            c.self_update_dir,
            Some(PathBuf::from("/var/packages/kroma/var/releases"))
        );
        assert_eq!(c.web_dir.as_deref(), Some(web.path()));

        clear_env();
    }

    #[test]
    fn from_env_edge_cases_for_port_key_enrich_and_webdir() {
        let _g = env_guard();
        clear_env();

        // A non-numeric port falls back to the default.
        env::set_var("KROMA_PORT", "not-a-port");
        // An explicit-but-empty key falls back to the built-in.
        env::set_var("KROMA_TMDB_API_KEY", "   ");
        // Any other enrich spelling than the off-words stays enabled.
        env::set_var("KROMA_TMDB_ENRICH", "yes-please");
        // A web dir without `_shell.html` is rejected.
        let bad = kroma_testing::temp_dir("webdir-bad");
        env::set_var("KROMA_WEB_DIR", bad.path().to_str().unwrap());

        let c = Config::from_env();
        assert_eq!(c.port, 4040);
        assert_eq!(c.tmdb_api_key.as_deref(), Some(BUILTIN_TMDB_API_KEY));
        assert!(c.tmdb_enrich);
        assert!(c.web_dir.is_none());

        for off in ["0", "false", "no", "off"] {
            env::set_var("KROMA_TMDB_ENRICH", off);
            assert!(
                !Config::from_env().tmdb_enrich,
                "{off} should disable enrich"
            );
        }
        env::set_var("KROMA_WEB_URL", "");
        assert!(Config::from_env().web_url.is_none());
        assert!(Config::from_env().mail_relay_url.is_none());
        assert!(Config::from_env().releases_url.is_none());

        clear_env();
    }
}
