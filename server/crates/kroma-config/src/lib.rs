//! Runtime configuration, sourced entirely from environment variables with
//! sensible defaults so the server runs out-of-the-box.

mod install;
mod provider;
#[cfg(test)]
mod tests;
mod vars;

use std::net::{IpAddr, SocketAddr};
use std::path::PathBuf;

pub use install::Install;
pub use provider::ProviderEnv;
use vars::{base_url, folder, folders, list, number, origins, switch, text, text_or, unless_off};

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

impl Config {
    /// Build configuration from the process environment.
    pub fn from_env() -> Self {
        Config {
            host: text("KROMA_HOST").unwrap_or_else(|| "0.0.0.0".into()),
            port: number("KROMA_PORT").unwrap_or(4040),
            media_dirs: folders("KROMA_MEDIA_DIRS"),
            movies_dirs: folders("KROMA_MOVIES_DIRS"),
            series_dirs: folders("KROMA_SERIES_DIRS"),
            data_dir: std::env::var_os("KROMA_DATA_DIR").map_or("./data".into(), PathBuf::from),
            tmdb_api_key: text("KROMA_TMDB_API_KEY").or_else(|| Some(BUILTIN_TMDB_API_KEY.into())),
            tmdb_language: text("KROMA_TMDB_LANGUAGE").unwrap_or_else(|| "en-US".into()),
            tmdb_enrich: unless_off("KROMA_TMDB_ENRICH"),
            demo_media: unless_off("KROMA_DEMO_MEDIA"),
            web_url: base_url("KROMA_WEB_URL"),
            mail_relay_url: base_url("KROMA_MAIL_RELAY_URL"),
            releases_url: base_url("KROMA_RELEASES_URL"),
            update_dir: folder("KROMA_UPDATE_DIR"),
            self_update_dir: folder("KROMA_SELF_UPDATE_DIR"),
            web_dir: folder("KROMA_WEB_DIR").filter(|dir| dir.join("_shell.html").is_file()),
            https_override: switch("KROMA_HTTPS"),
            https_port_override: number("KROMA_HTTPS_PORT"),
            tls_extra_sans: list("KROMA_TLS_SANS"),
            https_redirect_override: switch("KROMA_HTTPS_REDIRECT"),
            trusted_proxies: list("KROMA_TRUSTED_PROXIES"),
            allowed_origins: origins("KROMA_ALLOWED_ORIGINS"),
            public_ip_url: text_or("KROMA_PUBLIC_IP_URL", DEFAULT_PUBLIC_IP_URL),
            acme_directory: text("KROMA_ACME_DIRECTORY"),
            install: Install::from_env(),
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
