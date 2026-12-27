//! qBittorrent WebUI connector (`/api/v2`, cookie-authenticated form posts
//! over curl). The SID cookie lives in a per-endpoint jar file; a 403 answer
//! re-logs-in once and replays. qBittorrent's add endpoint returns no hash, so
//! the ref comes from the magnet URI or the caller's hash of the `.torrent` it
//! uploads, else from diffing the KROMA category before/after the add.

use std::path::PathBuf;
use std::time::Duration;

use anyhow::{Result, bail};
use kroma::http::{Fetch, Response};
use serde_json::Value;

use torrents::{Client, Removal};

mod add;
mod port;
mod status;
pub mod types;

pub use types::{cookie_jar_path, magnet_info_hash};

/// The `tv.kroma.torrents` contract, whose `client` point this module answers.
pub mod torrents {
    kroma::contract!("tv.kroma.torrents");
}

pub struct QBittorrent {
    base: String,
    username: String,
    password: String,
    jar: PathBuf,
    poll: Duration,
}

impl QBittorrent {
    pub fn new(client: &Client, jar: PathBuf) -> Self {
        Self {
            base: client.url.trim_end_matches('/').to_string(),
            username: client.username.clone(),
            password: client.password.clone(),
            jar,
            poll: Duration::from_millis(700),
        }
    }

    fn fetch(&self) -> Fetch {
        Fetch::new()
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

    fn get(&self, path: &str, params: &[(&str, &str)]) -> Result<Response> {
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

    fn send(&self, call: impl Fn(Fetch) -> Result<Response>) -> Result<Response> {
        let resp = call(self.fetch())?;
        if resp.status == 403 {
            self.login()?;
            return call(self.fetch());
        }
        Ok(resp)
    }

    fn post(&self, path: &str, fields: &[(&str, &str)]) -> Result<Response> {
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

    pub fn remove(&self, removal: &Removal) -> Result<()> {
        let delete_files = if removal.delete_data { "true" } else { "false" };
        self.post(
            "/api/v2/torrents/delete",
            &[
                ("hashes", removal.client_ref.as_str()),
                ("deleteFiles", delete_files),
            ],
        )
        .map(|_| ())
    }
}

/// The qBittorrent engine has no lifecycle and no admin routes of its own: being
/// installed and enabled IS the registration, because the download module
/// resolves whoever answers the point when it needs an engine. Disabling it stops
/// the process, and the point stops resolving to it.
pub struct QbittorrentModule;

impl kroma::Module for QbittorrentModule {
    fn points(&self) -> kroma::Router {
        torrents::client::provide(port::ClientPoint)
    }
}

#[cfg(test)]
mod tests {
    use std::sync::Mutex;

    use base64::Engine as _;
    use base64::engine::general_purpose::STANDARD;
    use kroma::testing::{FakeUpstream, Received};

    use super::*;
    use crate::torrents::{AddArgs, State};

    type Answers = &'static [(&'static str, &'static [(u16, &'static str)])];

    const LOGIN: &str = "POST /api/v2/auth/login";
    const ADD: &str = "POST /api/v2/torrents/add";
    const INFO: &str = "GET /api/v2/torrents/info";
    const STOP: &str = "POST /api/v2/torrents/stop";

    struct FakeQbit {
        server: FakeUpstream,
        jar_dir: kroma::testing::TempDir,
    }

    fn named(call: &Received) -> String {
        format!("{} {}", call.method, call.path())
    }

    impl FakeQbit {
        fn start(answers: Answers) -> Self {
            let heard: Mutex<Vec<String>> = Mutex::default();
            let answer = move |call: &Received| {
                let mut heard = heard.lock().unwrap();
                let earlier = heard.iter().filter(|name| **name == named(call)).count();
                heard.push(named(call));
                let known = answers.iter().find(|(name, _)| *name == named(call));
                known.map_or((200, "Ok."), |(_, said)| said[earlier.min(said.len() - 1)])
            };
            Self {
                server: FakeUpstream::new().fallback(answer),
                jar_dir: kroma::testing::temp_dir("qbit-jar"),
            }
        }

        fn client(&self) -> QBittorrent {
            let client = Client {
                url: self.server.url(),
                username: "u".into(),
                password: "p".into(),
                ..Client::default()
            };
            QBittorrent::new(&client, self.jar_dir.path().join("cookies.txt"))
        }

        fn impatient(&self) -> QBittorrent {
            QBittorrent {
                poll: Duration::ZERO,
                ..self.client()
            }
        }

        fn requests(&self) -> Vec<String> {
            self.server.requests().iter().map(named).collect()
        }

        fn last_body(&self) -> String {
            self.server.requests().last().unwrap().text()
        }
    }

    const HEALTHY: Answers = &[
        ("GET /api/v2/app/version", &[(200, "v4.6.0")]),
        (
            INFO,
            &[(
                200,
                r#"[{"hash":"abc","name":"A Film","progress":0.5,"state":"downloading",
                     "dlspeed":100,"upspeed":10,"num_leechs":2,"num_seeds":3,
                     "num_incomplete":5,"num_complete":7,"size":1234,"save_path":"/d"}]"#,
            )],
        ),
        ("GET /api/v2/torrents/files", &[(200, r#"[{"name":"a.mkv"}]"#)]),
    ];

    #[test]
    fn test_reports_the_server_version() {
        let s = FakeQbit::start(HEALTHY);
        assert_eq!(s.client().test().unwrap(), "qBittorrent v4.6.0");
        assert!(s.requests().contains(&LOGIN.to_string()));
    }

    #[test]
    fn a_post_refused_for_an_expired_session_logs_in_and_is_sent_again() {
        let s = FakeQbit::start(&[(STOP, &[(403, "Forbidden"), (200, "Ok.")])]);

        s.client().pause("abc").unwrap();

        assert_eq!(s.requests(), [STOP, LOGIN, STOP]);
    }

    #[test]
    fn a_login_the_server_does_not_confirm_is_an_error() {
        // qBittorrent answers 200 with "Fails." on bad credentials, so the STATUS
        // is not enough - the body has to be read.
        let s = FakeQbit::start(&[(LOGIN, &[(200, "Fails.")])]);
        let err = s.client().test().unwrap_err().to_string();
        assert!(err.contains("authentication failed"), "{err}");
    }

    #[test]
    fn a_204_login_response_is_success() {
        let s = FakeQbit::start(&[
            (LOGIN, &[(204, "")]),
            ("GET /api/v2/app/version", &[(200, "v5.0.0")]),
        ]);
        assert_eq!(s.client().test().unwrap(), "qBittorrent v5.0.0");
    }

    #[test]
    fn a_403_re_logs_in_and_replays_the_request() {
        // The SID cookie expires; the connector must recover silently rather than
        // surfacing a 403 to the user mid-download.
        let s = FakeQbit::start(&[
            (INFO, &[(403, "Forbidden"), (200, r#"[{"hash":"abc","state":"downloading"}]"#)]),
            ("GET /api/v2/torrents/files", &[(200, "[]")]),
        ]);
        let status = s.client().status("abc").unwrap();
        assert!(status.is_some(), "the replay after re-login must succeed");

        assert_eq!(s.requests()[..3], [INFO, LOGIN, INFO]);
    }

    #[test]
    fn status_maps_a_live_torrent_onto_the_port_shape() {
        let s = FakeQbit::start(HEALTHY);
        let st = s.client().status("abc").unwrap().expect("a status");

        assert_eq!(st.name, "A Film");
        assert_eq!(st.progress, 0.5);
        assert_eq!(st.state, State::Downloading);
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
    fn status_is_none_for_a_hash_the_server_does_not_know() {
        let s = FakeQbit::start(&[(INFO, &[(200, "[]")])]);
        assert!(s.client().status("gone").unwrap().is_none());
    }

    #[test]
    fn an_errored_torrent_carries_its_state_as_the_error() {
        const BROKEN: &str = r#"[{"hash":"abc","state":"missingFiles","progress":0.9}]"#;
        let s = FakeQbit::start(&[(INFO, &[(200, BROKEN)])]);
        let st = s.client().status("abc").unwrap().unwrap();
        assert_eq!(st.state, State::Error);
        assert_eq!(st.error.as_deref(), Some("state: missingFiles"));
    }

    #[test]
    fn add_takes_the_hash_straight_from_a_magnet() {
        let s = FakeQbit::start(HEALTHY);
        let req = AddArgs {
            magnet_or_url: "magnet:?xt=urn:btih:0123456789abcdef0123456789abcdef01234567".into(),
            download_dir: Some("/downloads".into()),
            ..torrent_link("kroma")
        };
        let hash = s.client().add(&req).unwrap();

        assert_eq!(hash, "0123456789abcdef0123456789abcdef01234567");
        assert!(!s.requests().contains(&INFO.to_string()));
    }

    #[test]
    fn add_fails_loudly_when_the_server_rejects_the_torrent() {
        let s = FakeQbit::start(&[(ADD, &[(200, "Fails.")])]);
        let req = AddArgs {
            magnet_or_url: "magnet:?xt=urn:btih:0123456789abcdef0123456789abcdef01234567".into(),
            ..torrent_link("kroma")
        };
        let err = s.client().add(&req).unwrap_err().to_string();
        assert!(err.contains("rejected"), "{err}");
    }

    fn torrent_link(label: &str) -> AddArgs {
        AddArgs {
            magnet_or_url: "https://tracker.invalid/download/1".into(),
            label: label.into(),
            ..AddArgs::default()
        }
    }

    fn uploading(info_hash: Option<&str>) -> AddArgs {
        AddArgs {
            torrent_b64: Some(STANDARD.encode(TORRENT)),
            info_hash: info_hash.map(str::to_owned),
            ..torrent_link("kroma")
        }
    }

    const TORRENT: &[u8] = b"d4:infod6:lengthi1e4:name1:a12:piece lengthi16384e6:pieces0:ee";

    #[test]
    fn a_link_qbittorrent_never_lists_reads_as_not_added_rather_than_as_a_lost_hash() {
        let s = FakeQbit::start(&[(INFO, &[(200, "[]")])]);

        let err = s
            .impatient()
            .add(&torrent_link("kroma"))
            .unwrap_err()
            .to_string();

        assert!(err.contains("listed no torrent from it in time"), "{err}");
        assert!(!err.contains("could not identify"), "{err}");
    }

    #[test]
    fn a_link_is_identified_by_the_torrent_that_appears_in_the_category() {
        const OLD: (u16, &str) = (200, r#"[{"hash":"old"}]"#);
        const BOTH: (u16, &str) = (200, r#"[{"hash":"old"},{"hash":"new"}]"#);
        let s = FakeQbit::start(&[(INFO, &[OLD, OLD, BOTH])]);

        assert_eq!(s.impatient().add(&torrent_link("kroma")).unwrap(), "new");
    }

    #[test]
    fn a_fetched_torrent_file_is_uploaded_and_answers_the_hash_it_came_with() {
        let s = FakeQbit::start(HEALTHY);
        let req = AddArgs {
            download_dir: Some("/downloads".into()),
            ..uploading(Some("ABCDEF0123456789ABCDEF0123456789ABCDEF01"))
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
        assert!(!s.requests().contains(&INFO.to_string()));
    }

    #[test]
    fn a_torrent_file_qbittorrent_calls_invalid_is_refused_as_invalid() {
        let s = FakeQbit::start(&[(ADD, &[(415, "Torrent file is not valid")])]);
        let req = uploading(Some("abcdef0123456789abcdef0123456789abcdef01"));

        let err = s.impatient().add(&req).unwrap_err().to_string();

        assert!(err.contains("invalid"), "{err}");
    }

    #[test]
    fn an_add_qbittorrent_answers_with_a_server_error_says_so() {
        let s = FakeQbit::start(&[(ADD, &[(500, "internal error")]), (INFO, &[(200, "[]")])]);

        let err = s
            .impatient()
            .add(&torrent_link("kroma"))
            .unwrap_err()
            .to_string();

        assert!(err.contains("HTTP 500"), "{err}");
    }

    #[test]
    fn a_torrent_file_with_no_hash_is_found_by_the_category_diff() {
        let s = FakeQbit::start(&[(INFO, &[(200, "[]"), (200, r#"[{"hash":"fresh"}]"#)])]);
        let req = uploading(None);

        assert_eq!(s.impatient().add(&req).unwrap(), "fresh");
    }

    #[test]
    fn the_lifecycle_verbs_hit_their_endpoints() {
        let s = FakeQbit::start(HEALTHY);
        let c = s.client();
        c.pause("abc").unwrap();
        c.resume("abc").unwrap();
        c.reannounce("abc").unwrap();
        c.remove(&Removal {
            client_ref: "abc".into(),
            delete_data: true,
        })
        .unwrap();

        assert_eq!(
            s.requests(),
            [
                STOP,
                "POST /api/v2/torrents/start",
                "POST /api/v2/torrents/reannounce",
                "POST /api/v2/torrents/delete",
            ]
        );
    }

    #[test]
    fn a_qbittorrent_before_5_0_is_paused_and_resumed_by_the_old_names() {
        let s = FakeQbit::start(&[
            (STOP, &[(404, "Not Found")]),
            ("POST /api/v2/torrents/start", &[(404, "Not Found")]),
        ]);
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
    fn a_pause_qbittorrent_refuses_for_another_reason_is_not_retried_under_the_old_name() {
        let s = FakeQbit::start(&[(STOP, &[(409, "Conflict")])]);

        let err = s.client().pause("abc").unwrap_err().to_string();

        assert!(err.contains("HTTP 409"), "{err}");
        assert_eq!(s.requests(), [STOP]);
    }

    #[test]
    fn statuses_read_every_torrent_in_one_call_without_file_lists() {
        const TWO: &str = r#"[{"hash":"aaa","name":"A","progress":0.5,"state":"downloading","dlspeed":7},
            {"hash":"bbb","name":"B","progress":1.0,"state":"stoppedUP"}]"#;
        let s = FakeQbit::start(&[(INFO, &[(200, TWO)])]);
        let refs = ["aaa".to_string(), "bbb".to_string(), "gone".to_string()];

        let statuses = s.client().statuses(&refs).unwrap();

        assert_eq!(s.requests(), [INFO], "one call, and no list of files");
        assert_eq!(
            s.server.requests()[0].query("hashes").as_deref(),
            Some("aaa|bbb|gone")
        );
        assert_eq!(statuses.len(), 2);
        assert_eq!(statuses[0].client_ref, "aaa");
        assert_eq!(statuses[0].down_bps, 7);
        assert_eq!(statuses[1].state, State::Completed);
        assert!(statuses.iter().all(|st| st.files.is_empty()));
    }

    #[test]
    fn statuses_of_nothing_ask_nothing() {
        let unreachable = Client {
            url: "http://127.0.0.1:1".into(),
            ..Client::default()
        };
        let client = QBittorrent::new(&unreachable, std::path::PathBuf::from("/tmp/none.cookies"));

        assert!(client.statuses(&[]).unwrap().is_empty());
    }

    #[test]
    fn cookie_jars_are_stable_and_distinct() {
        let a = Client {
            url: "http://a:8080".into(),
            username: "u".into(),
            ..Client::default()
        };
        let b = Client {
            url: "http://b:8080".into(),
            ..a.clone()
        };
        let dir = std::path::Path::new("/tmp");
        assert_eq!(cookie_jar_path(dir, &a), cookie_jar_path(dir, &a));
        assert_ne!(cookie_jar_path(dir, &a), cookie_jar_path(dir, &b));
        let c = Client {
            username: "other".into(),
            ..a.clone()
        };
        assert_ne!(cookie_jar_path(dir, &a), cookie_jar_path(dir, &c));
        let name = cookie_jar_path(dir, &a)
            .file_name()
            .unwrap()
            .to_string_lossy()
            .into_owned();
        assert!(name.starts_with("qbit-") && name.ends_with(".cookies"));
    }

    #[test]
    fn new_trims_trailing_slash_from_base() {
        let client = Client {
            url: "http://host:8080/".into(),
            username: "u".into(),
            password: "p".into(),
            ..Client::default()
        };
        let q = QBittorrent::new(&client, std::path::PathBuf::from("/tmp/j.cookies"));
        assert_eq!(q.base, "http://host:8080");
        assert_eq!(q.username, "u");
        assert_eq!(q.password, "p");
    }

    #[test]
    fn magnet_hash_extraction() {
        let h =
            magnet_info_hash("magnet:?xt=urn:btih:ABCDEF0123456789ABCDEF0123456789ABCDEF01&dn=x");
        assert_eq!(
            h.as_deref(),
            Some("abcdef0123456789abcdef0123456789abcdef01")
        );
        assert_eq!(
            magnet_info_hash("magnet:?xt=urn:btih:ABCDEFGHIJKLMNOPQRSTUVWXYZ234567").as_deref(),
            Some("abcdefghijklmnopqrstuvwxyz234567")
        );
        assert_eq!(magnet_info_hash("http://x/a.torrent"), None);
        assert_eq!(magnet_info_hash("magnet:?xt=urn:btih:tooShort"), None);
    }
}
