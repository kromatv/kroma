//! qBittorrent WebUI connector (`/api/v2`, cookie-authenticated form posts
//! over curl). The SID cookie lives in a per-endpoint jar file; a 403 answer
//! re-logs-in once and replays. qBittorrent's add endpoint returns no hash, so
//! the ref comes from the magnet URI or the caller's hash of the `.torrent` it
//! uploads, else from diffing the KROMA category before/after the add.

use std::path::PathBuf;
use std::time::Duration;

use anyhow::{Result, bail};
use serde_json::Value;

mod add;
pub mod port;
mod status;
pub mod types;

pub use types::{
    cookie_jar_path, magnet_info_hash, AddTorrentReq, ClientDef, TorrentState, TorrentStatus,
};

pub struct QBittorrent {
    base: String,
    username: String,
    password: String,
    jar: PathBuf,
    poll: Duration,
}

impl QBittorrent {
    pub fn new(def: &ClientDef, jar: PathBuf) -> Self {
        Self {
            base: def.url.trim_end_matches('/').to_string(),
            username: def.username.clone(),
            password: def.password.clone(),
            jar,
            poll: Duration::from_millis(700),
        }
    }

    fn fetch(&self) -> kroma_module_sdk::http::Fetch {
        kroma_module_sdk::http::Fetch::new()
            .purpose("download-client")
            .max_time(60)
            .cookie_jar(&self.jar)
    }

    fn login(&self) -> Result<()> {
        let resp = self.fetch().post_form(
            &format!("{}/api/v2/auth/login", self.base),
            &[("username", &self.username), ("password", &self.password)],
        )?;
        let resp = resp.ensure_ok()?;
        // qBittorrent >= 4.6 returns 204 No Content on success; older versions
        // return 200 with "Ok." in the body. A 2xx status (validated by
        // ensure_ok) is the reliable signal; the body text is a legacy check.
        if resp.status != 204 && !resp.text().contains("Ok") {
            bail!("authentication failed (check username/password)");
        }
        Ok(())
    }

    fn get(&self, path: &str, params: &[(&str, &str)]) -> Result<kroma_module_sdk::http::Response> {
        let url = format!("{}{path}", self.base);
        let build = || {
            let mut f = self.fetch();
            for (k, v) in params {
                f = f.query(k, v.to_string());
            }
            f
        };
        let resp = build().get(&url)?;
        if resp.status == 403 {
            self.login()?;
            return build().get(&url)?.ensure_ok();
        }
        resp.ensure_ok()
    }

    fn send(
        &self,
        call: impl Fn(kroma_module_sdk::http::Fetch) -> Result<kroma_module_sdk::http::Response>,
    ) -> Result<kroma_module_sdk::http::Response> {
        let resp = call(self.fetch())?;
        if resp.status == 403 {
            self.login()?;
            return call(self.fetch());
        }
        Ok(resp)
    }

    fn post(
        &self,
        path: &str,
        fields: &[(&str, &str)],
    ) -> Result<kroma_module_sdk::http::Response> {
        let url = format!("{}{path}", self.base);
        self.send(|f| f.post_form(&url, fields))?.ensure_ok()
    }

    fn post_renamed(&self, verb: &str, before_5_0: &str, fields: &[(&str, &str)]) -> Result<()> {
        let url = format!("{}/api/v2/torrents/{verb}", self.base);
        let resp = self.send(|f| f.post_form(&url, fields))?;
        if resp.status == 404 {
            return self
                .post(&format!("/api/v2/torrents/{before_5_0}"), fields)
                .map(|_| ());
        }
        resp.ensure_ok().map(|_| ())
    }

    fn torrents_info(&self, params: &[(&str, &str)]) -> Result<Vec<Value>> {
        let resp = self.get("/api/v2/torrents/info", params)?;
        resp.json::<Vec<Value>>()
    }
}

/// The engine itself. [`port`] serves these over the `download-client` point;
/// nothing here implements a trait another crate owns.
impl QBittorrent {
    pub fn test(&self) -> Result<String> {
        self.login()?;
        let version = self.get("/api/v2/app/version", &[])?.text();
        Ok(format!("qBittorrent {}", version.trim()))
    }

    pub fn pause(&self, client_ref: &str) -> Result<()> {
        self.post_renamed("stop", "pause", &[("hashes", client_ref)])
    }

    pub fn resume(&self, client_ref: &str) -> Result<()> {
        self.post_renamed("start", "resume", &[("hashes", client_ref)])
    }

    pub fn reannounce(&self, client_ref: &str) -> Result<()> {
        self.post("/api/v2/torrents/reannounce", &[("hashes", client_ref)])
            .map(|_| ())
    }

    pub fn remove(&self, client_ref: &str, delete_data: bool) -> Result<()> {
        self.post(
            "/api/v2/torrents/delete",
            &[
                ("hashes", client_ref),
                ("deleteFiles", if delete_data { "true" } else { "false" }),
            ],
        )
        .map(|_| ())
    }
}

/// The client `kind` this module answers for, and the instance name the
/// download module resolves it under. It is declared in `module.json` as well,
/// which is what the supervisor reads.
pub const KIND: &str = "qbittorrent";

pub const MODULE_ID: &str = "tv.kroma.engine.qbittorrent";

use kroma_module_sdk::EmbeddedModule;
pub const MODULE: EmbeddedModule = kroma_module_sdk::embedded_module!();

/// The qBittorrent engine has no lifecycle and no admin routes of its own: being
/// installed and enabled IS the registration, because the download module
/// resolves whoever answers the point when it needs an engine. Disabling it stops
/// the process, and the point stops resolving to it.
pub struct QbittorrentModule;

#[kroma_module_sdk::host::async_trait]
impl<S: kroma_module_sdk::host::HostCtx + Clone + Send + Sync + 'static>
    kroma_module_sdk::host::ServerModule<S> for QbittorrentModule
{
    fn id(&self) -> &'static str {
        MODULE_ID
    }
}

/// This module's backend behavior, for the host's generic module roster.
pub fn server_module<S: kroma_module_sdk::host::HostCtx + Clone + Send + Sync + 'static>(
) -> Box<dyn kroma_module_sdk::host::ServerModule<S>> {
    Box::new(QbittorrentModule)
}

#[cfg(test)]
mod tests {
    use std::io::{BufRead, BufReader, Read, Write};
    use std::net::TcpListener;
    use std::sync::{Arc, Mutex};

    use super::*;

    // `Fetch` shells out to curl, so this has to be a real socket rather than a
    // mocked client - which exercises the connector's actual request/response
    // handling, cookie jar included.
    struct FakeQbit {
        base: String,
        seen: Arc<Mutex<Vec<String>>>,
        targets: Arc<Mutex<Vec<String>>>,
        bodies: Arc<Mutex<Vec<Vec<u8>>>>,
        jar_dir: kroma_module_sdk::testing::TempDir,
    }

    // (status, body)
    type Reply = (u16, String);

    fn read_request(reader: &mut impl BufRead) -> Option<(String, String, usize)> {
        let mut first = String::new();
        if reader.read_line(&mut first).unwrap_or(0) == 0 {
            return None;
        }
        // "GET /path?query HTTP/1.1" -> "GET /path"
        let mut parts = first.split_whitespace();
        let method = parts.next().unwrap_or("").to_string();
        let target = parts.next().unwrap_or("").to_string();
        let path = target.split('?').next().unwrap_or("").to_string();

        let mut len = 0usize;
        loop {
            let mut line = String::new();
            if reader.read_line(&mut line).unwrap_or(0) == 0 || line == "\r\n" {
                return Some((format!("{method} {path}"), target, len));
            }
            if let Some(v) = line.to_ascii_lowercase().strip_prefix("content-length:") {
                len = v.trim().parse().unwrap_or(0);
            }
        }
    }

    fn write_reply(stream: &mut impl Write, (status, body): Reply) {
        let reason = if status == 200 { "OK" } else { "ERR" };
        let resp = format!(
            "HTTP/1.1 {status} {reason}\r\nContent-Length: {}\r\nContent-Type: application/json\r\nConnection: close\r\n\r\n{body}",
            body.len()
        );
        let _ = stream.write_all(resp.as_bytes());
        let _ = stream.flush();
    }

    impl FakeQbit {
        // `route` maps a request line ("POST /api/v2/auth/login") plus the 1-based
        // call count for that route to a reply.
        fn start(route: impl Fn(&str, usize) -> Reply + Send + 'static) -> Self {
            let listener = TcpListener::bind("127.0.0.1:0").expect("bind");
            let port = listener.local_addr().unwrap().port();
            let seen = Arc::new(Mutex::new(Vec::new()));
            let log = Arc::clone(&seen);
            let bodies = Arc::new(Mutex::new(Vec::new()));
            let kept = Arc::clone(&bodies);
            let targets = Arc::new(Mutex::new(Vec::new()));
            let heard = Arc::clone(&targets);

            std::thread::spawn(move || {
                let mut counts: std::collections::HashMap<String, usize> =
                    std::collections::HashMap::new();
                for stream in listener.incoming() {
                    let Ok(mut stream) = stream else { break };
                    let mut reader = BufReader::new(stream.try_clone().unwrap());
                    let Some((key, target, len)) = read_request(&mut reader) else {
                        continue;
                    };
                    heard.lock().unwrap().push(target);

                    let mut body = vec![0u8; len];
                    let _ = reader.read_exact(&mut body);
                    kept.lock().unwrap().push(body);

                    let n = counts.entry(key.clone()).or_insert(0);
                    *n += 1;
                    let reply = route(&key, *n);
                    log.lock().unwrap().push(key);
                    write_reply(&mut stream, reply);
                }
            });

            Self {
                base: format!("http://127.0.0.1:{port}"),
                seen,
                targets,
                bodies,
                jar_dir: kroma_module_sdk::testing::temp_dir("qbit-jar"),
            }
        }

        fn client(&self) -> QBittorrent {
            let def = ClientDef {
                kind: "qbittorrent".into(),
                url: self.base.clone(),
                username: "u".into(),
                password: "p".into(),
            };
            QBittorrent::new(&def, self.jar_dir.path().join("cookies.txt"))
        }

        fn requests(&self) -> Vec<String> {
            self.seen.lock().unwrap().clone()
        }

        fn targets(&self) -> Vec<String> {
            self.targets.lock().unwrap().clone()
        }

        fn impatient(&self) -> QBittorrent {
            let mut client = self.client();
            client.poll = Duration::ZERO;
            client
        }

        fn last_body(&self) -> String {
            let bodies = self.bodies.lock().unwrap();
            String::from_utf8_lossy(bodies.last().map_or(&[][..], Vec::as_slice)).into_owned()
        }
    }

    fn healthy(key: &str, _n: usize) -> Reply {
        match key {
            "POST /api/v2/auth/login" => (200, "Ok.".into()),
            "GET /api/v2/app/version" => (200, "v4.6.0".into()),
            "GET /api/v2/torrents/info" => (
                200,
                r#"[{"hash":"abc","name":"A Film","progress":0.5,"state":"downloading",
                     "dlspeed":100,"upspeed":10,"num_leechs":2,"num_seeds":3,
                     "num_incomplete":5,"num_complete":7,"size":1234,"save_path":"/d"}]"#
                    .into(),
            ),
            "GET /api/v2/torrents/files" => (200, r#"[{"name":"a.mkv"}]"#.into()),
            _ => (200, "Ok.".into()),
        }
    }

    #[test]
    #[cfg_attr(target_family = "wasm", ignore = "binds a test server, and a component holds no socket")]
    fn test_reports_the_server_version() {
        let s = FakeQbit::start(healthy);
        // Exercises login + GET over a real socket, cookie jar included.
        assert_eq!(s.client().test().unwrap(), "qBittorrent v4.6.0");
        assert!(s
            .requests()
            .contains(&"POST /api/v2/auth/login".to_string()));
    }

    #[test]
    #[cfg_attr(target_family = "wasm", ignore = "binds a test server, and a component holds no socket")]
    fn a_post_refused_for_an_expired_session_logs_in_and_is_sent_again() {
        let s = FakeQbit::start(|key, n| match (key, n) {
            ("POST /api/v2/torrents/stop", 1) => (403, "Forbidden".into()),
            _ => (200, "Ok.".into()),
        });

        s.client().pause("abc").unwrap();

        let reqs = s.requests();
        let stops = reqs.iter().filter(|r| *r == "POST /api/v2/torrents/stop").count();
        assert_eq!(stops, 2, "{reqs:?}");
        assert!(reqs.contains(&"POST /api/v2/auth/login".to_string()), "{reqs:?}");
    }

    #[test]
    #[cfg_attr(target_family = "wasm", ignore = "binds a test server, and a component holds no socket")]
    fn a_login_the_server_does_not_confirm_is_an_error() {
        // qBittorrent answers 200 with "Fails." on bad credentials, so the STATUS
        // is not enough - the body has to be read.
        let s = FakeQbit::start(|key, _| match key {
            "POST /api/v2/auth/login" => (200, "Fails.".into()),
            _ => (200, String::new()),
        });
        let err = s.client().test().unwrap_err().to_string();
        assert!(err.contains("authentication failed"), "{err}");
    }

    #[test]
    #[cfg_attr(target_family = "wasm", ignore = "binds a test server, and a component holds no socket")]
    fn a_204_login_response_is_success() {
        // qBittorrent >= 4.6 returns 204 No Content (empty body) on success.
        let s = FakeQbit::start(|key, _| match key {
            "POST /api/v2/auth/login" => (204, String::new()),
            "GET /api/v2/app/version" => (200, "v5.0.0".into()),
            _ => (200, String::new()),
        });
        assert_eq!(s.client().test().unwrap(), "qBittorrent v5.0.0");
    }

    #[test]
    #[cfg_attr(target_family = "wasm", ignore = "binds a test server, and a component holds no socket")]
    fn a_403_re_logs_in_and_replays_the_request() {
        // The SID cookie expires; the connector must recover silently rather than
        // surfacing a 403 to the user mid-download.
        let s = FakeQbit::start(|key, n| match (key, n) {
            ("POST /api/v2/auth/login", _) => (200, "Ok.".into()),
            ("GET /api/v2/torrents/info", 1) => (403, "Forbidden".into()),
            ("GET /api/v2/torrents/info", _) => {
                (200, r#"[{"hash":"abc","state":"downloading"}]"#.into())
            }
            _ => (200, String::new()),
        });
        let status = s.client().status("abc").unwrap();
        assert!(status.is_some(), "the replay after re-login must succeed");

        let reqs = s.requests();
        // Exactly the shape of the recovery: 403, login, retry.
        assert_eq!(reqs[0], "GET /api/v2/torrents/info");
        assert_eq!(reqs[1], "POST /api/v2/auth/login");
        assert_eq!(reqs[2], "GET /api/v2/torrents/info");
    }

    #[test]
    #[cfg_attr(target_family = "wasm", ignore = "binds a test server, and a component holds no socket")]
    fn status_maps_a_live_torrent_onto_the_port_shape() {
        let s = FakeQbit::start(healthy);
        let st = s.client().status("abc").unwrap().expect("a status");

        assert_eq!(st.name, "A Film");
        assert_eq!(st.progress, 0.5);
        assert_eq!(st.state, TorrentState::Downloading);
        assert_eq!((st.down_bps, st.up_bps), (100, 10));
        // Connected peers vs the swarm the tracker reported - two different
        // numbers the UI shows side by side.
        assert_eq!(st.peers, 5);
        assert_eq!(st.peers_seen, 12);
        assert_eq!(st.size_bytes, 1234);
        assert_eq!(st.files, vec!["a.mkv".to_string()]);
        assert!(st.error.is_none());
    }

    #[test]
    #[cfg_attr(target_family = "wasm", ignore = "binds a test server, and a component holds no socket")]
    fn status_is_none_for_a_hash_the_server_does_not_know() {
        let s = FakeQbit::start(|key, _| match key {
            "GET /api/v2/torrents/info" => (200, "[]".into()),
            _ => (200, "Ok.".into()),
        });
        // None, not an error: a torrent removed out of band is a normal state the
        // caller reconciles, not a failure.
        assert!(s.client().status("gone").unwrap().is_none());
    }

    #[test]
    #[cfg_attr(target_family = "wasm", ignore = "binds a test server, and a component holds no socket")]
    fn an_errored_torrent_carries_its_state_as_the_error() {
        let s = FakeQbit::start(|key, _| match key {
            "GET /api/v2/torrents/info" => (
                200,
                r#"[{"hash":"abc","state":"missingFiles","progress":0.9}]"#.into(),
            ),
            _ => (200, "Ok.".into()),
        });
        let st = s.client().status("abc").unwrap().unwrap();
        assert_eq!(st.state, TorrentState::Error);
        assert_eq!(st.error.as_deref(), Some("state: missingFiles"));
    }

    #[test]
    #[cfg_attr(target_family = "wasm", ignore = "binds a test server, and a component holds no socket")]
    fn add_takes_the_hash_straight_from_a_magnet() {
        let s = FakeQbit::start(healthy);
        let req = AddTorrentReq {
            magnet_or_url: "magnet:?xt=urn:btih:0123456789abcdef0123456789abcdef01234567",
            label: "kroma",
            download_dir: Some("/downloads"),
            only_files: None,
            torrent_bytes: None,
            info_hash: None,
        };
        let hash = s.client().add(&req).unwrap();

        assert_eq!(hash, "0123456789abcdef0123456789abcdef01234567");
        // A known hash means NO before/after category diff - that polling loop
        // sleeps for seconds and is only for .torrent URLs.
        assert!(!s
            .requests()
            .iter()
            .any(|r| r == "GET /api/v2/torrents/info"));
    }

    #[test]
    #[cfg_attr(target_family = "wasm", ignore = "binds a test server, and a component holds no socket")]
    fn add_fails_loudly_when_the_server_rejects_the_torrent() {
        let s = FakeQbit::start(|key, _| match key {
            "POST /api/v2/torrents/add" => (200, "Fails.".into()),
            _ => (200, "Ok.".into()),
        });
        let req = AddTorrentReq {
            magnet_or_url: "magnet:?xt=urn:btih:0123456789abcdef0123456789abcdef01234567",
            label: "kroma",
            download_dir: None,
            only_files: None,
            torrent_bytes: None,
            info_hash: None,
        };
        // Another 200-with-a-failure-body: silently returning a hash here would
        // leave the ledger tracking a download that never started.
        let err = s.client().add(&req).unwrap_err().to_string();
        assert!(err.contains("rejected"), "{err}");
    }

    fn torrent_link(label: &'static str) -> AddTorrentReq<'static> {
        AddTorrentReq {
            magnet_or_url: "https://tracker.invalid/download/1",
            label,
            download_dir: None,
            only_files: None,
            torrent_bytes: None,
            info_hash: None,
        }
    }

    const TORRENT: &[u8] = b"d4:infod6:lengthi1e4:name1:a12:piece lengthi16384e6:pieces0:ee";

    #[test]
    #[cfg_attr(
        target_family = "wasm",
        ignore = "binds a test server, and a component holds no socket"
    )]
    fn a_link_qbittorrent_never_lists_reads_as_not_added_rather_than_as_a_lost_hash() {
        let s = FakeQbit::start(|key, _| match key {
            "GET /api/v2/torrents/info" => (200, "[]".into()),
            _ => (200, "Ok.".into()),
        });

        let err = s
            .impatient()
            .add(&torrent_link("kroma"))
            .unwrap_err()
            .to_string();

        assert!(err.contains("listed no torrent from it in time"), "{err}");
        assert!(!err.contains("could not identify"), "{err}");
    }

    #[test]
    #[cfg_attr(
        target_family = "wasm",
        ignore = "binds a test server, and a component holds no socket"
    )]
    fn a_link_is_identified_by_the_torrent_that_appears_in_the_category() {
        let s = FakeQbit::start(|key, n| match (key, n) {
            ("GET /api/v2/torrents/info", 1) => (200, r#"[{"hash":"old"}]"#.into()),
            ("GET /api/v2/torrents/info", 2) => (200, r#"[{"hash":"old"}]"#.into()),
            ("GET /api/v2/torrents/info", _) => (200, r#"[{"hash":"old"},{"hash":"new"}]"#.into()),
            _ => (200, "Ok.".into()),
        });

        assert_eq!(s.impatient().add(&torrent_link("kroma")).unwrap(), "new");
    }

    #[test]
    #[cfg_attr(
        target_family = "wasm",
        ignore = "binds a test server, and a component holds no socket"
    )]
    fn a_fetched_torrent_file_is_uploaded_and_answers_the_hash_it_came_with() {
        let s = FakeQbit::start(healthy);
        let req = AddTorrentReq {
            torrent_bytes: Some(TORRENT),
            info_hash: Some("ABCDEF0123456789ABCDEF0123456789ABCDEF01"),
            download_dir: Some("/downloads"),
            ..torrent_link("kroma")
        };

        let hash = s.impatient().add(&req).unwrap();

        assert_eq!(hash, "abcdef0123456789abcdef0123456789abcdef01");
        let body = s.last_body();
        assert!(
            body.contains("name=\"torrents\"; filename=\"kroma.torrent\""),
            "{body}"
        );
        assert!(body.contains("6:pieces0:ee"), "{body}");
        assert!(
            body.contains("name=\"category\"\r\n\r\nkroma\r\n"),
            "{body}"
        );
        assert!(
            !body.contains("tracker.invalid"),
            "the link is not sent: {body}"
        );
        assert!(
            !s.requests()
                .iter()
                .any(|r| r == "GET /api/v2/torrents/info")
        );
    }

    #[test]
    #[cfg_attr(
        target_family = "wasm",
        ignore = "binds a test server, and a component holds no socket"
    )]
    fn a_torrent_file_qbittorrent_calls_invalid_is_refused_as_invalid() {
        let s = FakeQbit::start(|key, _| match key {
            "POST /api/v2/torrents/add" => (415, "Torrent file is not valid".into()),
            _ => (200, "Ok.".into()),
        });
        let req = AddTorrentReq {
            torrent_bytes: Some(TORRENT),
            info_hash: Some("abcdef0123456789abcdef0123456789abcdef01"),
            ..torrent_link("kroma")
        };

        let err = s.impatient().add(&req).unwrap_err().to_string();

        assert!(err.contains("invalid"), "{err}");
    }

    #[test]
    #[cfg_attr(
        target_family = "wasm",
        ignore = "binds a test server, and a component holds no socket"
    )]
    fn an_add_qbittorrent_answers_with_a_server_error_says_so() {
        let s = FakeQbit::start(|key, _| match key {
            "POST /api/v2/torrents/add" => (500, "internal error".into()),
            "GET /api/v2/torrents/info" => (200, "[]".into()),
            _ => (200, "Ok.".into()),
        });

        let err = s
            .impatient()
            .add(&torrent_link("kroma"))
            .unwrap_err()
            .to_string();

        assert!(err.contains("HTTP 500"), "{err}");
    }

    #[test]
    #[cfg_attr(
        target_family = "wasm",
        ignore = "binds a test server, and a component holds no socket"
    )]
    fn a_torrent_file_with_no_hash_is_found_by_the_category_diff() {
        let s = FakeQbit::start(|key, n| match (key, n) {
            ("GET /api/v2/torrents/info", 1) => (200, "[]".into()),
            ("GET /api/v2/torrents/info", _) => (200, r#"[{"hash":"fresh"}]"#.into()),
            _ => (200, "Ok.".into()),
        });
        let req = AddTorrentReq {
            torrent_bytes: Some(TORRENT),
            ..torrent_link("kroma")
        };

        assert_eq!(s.impatient().add(&req).unwrap(), "fresh");
    }

    #[test]
    #[cfg_attr(target_family = "wasm", ignore = "binds a test server, and a component holds no socket")]
    fn the_lifecycle_verbs_hit_their_endpoints() {
        let s = FakeQbit::start(healthy);
        let c = s.client();
        c.pause("abc").unwrap();
        c.resume("abc").unwrap();
        c.reannounce("abc").unwrap();
        c.remove("abc", true).unwrap();

        let reqs = s.requests();
        for path in [
            "POST /api/v2/torrents/stop",
            "POST /api/v2/torrents/start",
            "POST /api/v2/torrents/reannounce",
            "POST /api/v2/torrents/delete",
        ] {
            assert!(
                reqs.contains(&path.to_string()),
                "{path} not called: {reqs:?}"
            );
        }
    }

    #[test]
    #[cfg_attr(
        target_family = "wasm",
        ignore = "binds a test server, and a component holds no socket"
    )]
    fn a_qbittorrent_before_5_0_is_paused_and_resumed_by_the_old_names() {
        let s = FakeQbit::start(|key, _| match key {
            "POST /api/v2/torrents/stop" | "POST /api/v2/torrents/start" => {
                (404, "Not Found".into())
            }
            _ => (200, "Ok.".into()),
        });
        let c = s.client();

        c.pause("abc").unwrap();
        c.resume("abc").unwrap();

        let reqs = s.requests();
        assert!(
            reqs.contains(&"POST /api/v2/torrents/pause".to_string()),
            "{reqs:?}"
        );
        assert!(
            reqs.contains(&"POST /api/v2/torrents/resume".to_string()),
            "{reqs:?}"
        );
    }

    #[test]
    #[cfg_attr(
        target_family = "wasm",
        ignore = "binds a test server, and a component holds no socket"
    )]
    fn a_pause_qbittorrent_refuses_for_another_reason_is_not_retried_under_the_old_name() {
        let s = FakeQbit::start(|key, _| match key {
            "POST /api/v2/torrents/stop" => (409, "Conflict".into()),
            _ => (200, "Ok.".into()),
        });

        let err = s.client().pause("abc").unwrap_err().to_string();

        assert!(err.contains("HTTP 409"), "{err}");
        assert!(
            !s.requests()
                .contains(&"POST /api/v2/torrents/pause".to_string())
        );
    }

    #[test]
    #[cfg_attr(
        target_family = "wasm",
        ignore = "binds a test server, and a component holds no socket"
    )]
    fn statuses_read_every_torrent_in_one_call_without_file_lists() {
        let s = FakeQbit::start(|key, _| match key {
            "GET /api/v2/torrents/info" => (
                200,
                r#"[{"hash":"aaa","name":"A","progress":0.5,"state":"downloading","dlspeed":7},
                    {"hash":"bbb","name":"B","progress":1.0,"state":"stoppedUP"}]"#
                    .into(),
            ),
            _ => (200, "Ok.".into()),
        });
        let refs = ["aaa".to_string(), "bbb".to_string(), "gone".to_string()];

        let statuses = s.client().statuses(&refs).unwrap();

        let reqs = s.requests();
        let info = s
            .targets()
            .into_iter()
            .find(|t| t.starts_with("/api/v2/torrents/info?"))
            .unwrap_or_default();
        assert!(
            ["aaa", "bbb", "gone"].iter().all(|r| info.contains(r)),
            "{info}"
        );
        assert_eq!(statuses.len(), 2);
        assert_eq!(statuses[0].client_ref, "aaa");
        assert_eq!(statuses[0].down_bps, 7);
        assert_eq!(statuses[1].state, TorrentState::Completed);
        assert!(statuses.iter().all(|st| st.files.is_empty()));
        assert_eq!(
            reqs.iter()
                .filter(|r| *r == "GET /api/v2/torrents/info")
                .count(),
            1
        );
        assert!(!reqs.contains(&"GET /api/v2/torrents/files".to_string()));
    }

    #[test]
    fn statuses_of_nothing_ask_nothing() {
        let def = ClientDef {
            kind: "qbittorrent".into(),
            url: "http://127.0.0.1:1".into(),
            username: String::new(),
            password: String::new(),
        };
        let client = QBittorrent::new(&def, std::path::PathBuf::from("/tmp/none.cookies"));

        assert!(client.statuses(&[]).unwrap().is_empty());
    }

    #[test]
    fn cookie_jars_are_stable_and_distinct() {
        let a = ClientDef {
            kind: "qbittorrent".into(),
            url: "http://a:8080".into(),
            username: "u".into(),
            password: String::new(),
        };
        let b = ClientDef {
            url: "http://b:8080".into(),
            ..a.clone()
        };
        let dir = std::path::Path::new("/tmp");
        assert_eq!(cookie_jar_path(dir, &a), cookie_jar_path(dir, &a));
        assert_ne!(cookie_jar_path(dir, &a), cookie_jar_path(dir, &b));
        // Same URL, different user -> a distinct jar.
        let c = ClientDef {
            username: "other".into(),
            ..a.clone()
        };
        assert_ne!(cookie_jar_path(dir, &a), cookie_jar_path(dir, &c));
        // The tag is a 16-hex suffix on the `qbit-` prefix.
        let name = cookie_jar_path(dir, &a)
            .file_name()
            .unwrap()
            .to_string_lossy()
            .into_owned();
        assert!(name.starts_with("qbit-") && name.ends_with(".cookies"));
    }


    #[test]
    fn new_trims_trailing_slash_from_base() {
        let def = ClientDef {
            kind: "qbittorrent".into(),
            url: "http://host:8080/".into(),
            username: "u".into(),
            password: "p".into(),
        };
        let q = QBittorrent::new(&def, std::path::PathBuf::from("/tmp/j.cookies"));
        assert_eq!(q.base, "http://host:8080");
        assert_eq!(q.username, "u");
        assert_eq!(q.password, "p");
    }

    #[test]
    fn magnet_hash_extraction() {
        // 40-char hex info-hash, returned lowercased.
        let h =
            magnet_info_hash("magnet:?xt=urn:btih:ABCDEF0123456789ABCDEF0123456789ABCDEF01&dn=x");
        assert_eq!(
            h.as_deref(),
            Some("abcdef0123456789abcdef0123456789abcdef01")
        );
        // 32-char base32 info-hash is also accepted.
        assert_eq!(
            magnet_info_hash("magnet:?xt=urn:btih:ABCDEFGHIJKLMNOPQRSTUVWXYZ234567").as_deref(),
            Some("abcdefghijklmnopqrstuvwxyz234567")
        );
        // A plain http URL / a wrong-length hash -> None.
        assert_eq!(magnet_info_hash("http://x/a.torrent"), None);
        assert_eq!(magnet_info_hash("magnet:?xt=urn:btih:tooShort"), None);
    }
}
