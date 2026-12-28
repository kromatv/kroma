//! Reusable integration-test harness for the KROMA HTTP API.
//!
//! [`test_app`] builds the real application router over a fresh temp-file
//! SQLite DB, seeds the demo catalogue + search index, and mints an
//! all-permissions owner session. Requests run in-process via
//! [`tower::ServiceExt::oneshot`]: no socket, no network, no module.

mod ceiling;
mod direct;
mod importers;
mod mail_relay;
mod media;
mod modules;
mod passkey;
mod point_module;
mod requests;
mod socket;
mod sso;
mod waiting;

use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::Arc;

use axum::Router;
use kroma_engine::infra::probe::Ffprobe;
use kroma_engine::point::Point;
use tempfile::TempDir;

use crate::boot::state::Parts;
use crate::boot::wiring::{services_answering, wiring};
use crate::config::Config;
use crate::db;
use crate::model::{LibraryScope, Permission, User};
use crate::services::jobs::now_secs;
use crate::services::settings::{self, LibraryDef, Settings};
use crate::state::{AppState, SharedState};

pub use ceiling::{
    hold_at, household_where_the_viewer_is_held_at_ten, of_genres, rate_item, HeldHousehold,
};
pub use direct::{offer, offer_through_the_tunnel, proof_of, HOUSEHOLD_PUBLIC_IP, NEIGHBOUR};
pub use importers::{import_job_ended, importer_answering, importer_held, on_disk, IMPORTER};
pub use mail_relay::{relay_app, relay_paths, stub_relay};
pub use media::{
    byte_routes, device_of, household_where_the_viewer_only_sees_films, ticketed, FILM,
};
pub use modules::{
    installed_module, point_store_at, read_setting, registry_offering, registry_serving,
    store_row, store_settings, write_settings,
};
pub use passkey::{SoftPasskey, PASSKEY_ORIGIN};
pub use point_module::{module_answering, HeardCalls};
pub use requests::{fetch, get, get_from, opened, raw, raw_from, send, send_from, text, upload};
pub use socket::{serve, EventSocket};
pub use sso::{at_provider, ProviderRound, Returned, ORIGIN};
pub use waiting::{join, mint_invitation, put_to_wait, seed_waiting};

static SEQ: AtomicU32 = AtomicU32::new(0);

const FUTURE: i64 = 9_999_999_999;

/// A password every account rule accepts, for a test that registers or signs in.
pub const PASSWORD: &str = "a-test-password";

/// A fully wired app under test plus the handles a test needs to drive + assert.
/// `app` is the TCP listener's router, `seam` the one on the core's own socket
/// that modules on the socket seam call back on.
/// An account no database holds, for what only reads the value.
pub fn account(id: &str, permissions: &[Permission]) -> User {
    User {
        id: id.into(),
        email: format!("{id}@example.test"),
        username: id.into(),
        avatar_url: None,
        language: None,
        audio_language: None,
        subtitle_language: None,
        permissions: permissions.to_vec(),
        libraries: LibraryScope::All,
        created_at: "2026-01-01T00:00:00Z".into(),
        has_pin: false,
    }
}

pub struct TestApp {
    pub app: Router,
    pub seam: Router,
    pub state: SharedState,
    pub token: String,
    pub user_id: String,
    pub supervisor: Arc<kroma_module_supervisor::Supervisor>,
    // Last, so the pool and the router let go of the files before the directory goes.
    _data_dir: TempDir,
}

fn unique_data_dir() -> TempDir {
    let n = SEQ.fetch_add(1, Ordering::Relaxed);
    tempfile::Builder::new()
        .prefix(&format!("kroma-apitest-{n}-"))
        .tempdir()
        .expect("create temp data dir")
}

fn test_config(data_dir: PathBuf) -> Config {
    Config {
        host: "127.0.0.1".into(),
        port: 0,
        data_dir,
        tmdb_language: "en-US".into(),
        mail_relay_url: Some("http://127.0.0.1:1".into()),
        releases_url: Some("http://127.0.0.1:1".into()),
        acme_directory: Some("http://127.0.0.1:1/directory".into()),
        ..Default::default()
    }
}

fn test_supervisor(data_dir: &Path) -> Arc<kroma_module_supervisor::Supervisor> {
    kroma_module_supervisor::Supervisor::new(kroma_module_supervisor::SupervisorConfig {
        modules_dir: data_dir.join("modules"),
        core_port: 0,
        host_token: "test-host-token".into(),
        db_path: data_dir.join("kroma.db"),
        data_dir: data_dir.to_path_buf(),
        server_version: "0.0.0-test".into(),
        core_schema: kroma_module_store::core_schema().clone(),
        log_line: None,
    })
}

pub fn test_app() -> TestApp {
    build_app(None, &[], None)
}

const ALONE: &str = "KROMA_TEST_ALONE";

/// `test`, named by its whole path, again in a process of its own, for what a
/// process settles once. `None` in that process.
pub fn alone(test: &str) -> Option<Command> {
    if std::env::var_os(ALONE).is_some() {
        return None;
    }
    let mut again = Command::new(std::env::current_exe().unwrap());
    again.args(["--exact", test, "--nocapture"]).env(ALONE, "1");
    Some(again)
}

/// Like [`test_app`] but speaking to a mail relay at `relay_url`, a stub a
/// test runs on a local port, rather than the closed port the default aims at.
pub fn test_app_with_mail_relay(relay_url: &str) -> TestApp {
    build_app(None, &[], Some(relay_url))
}

/// Like [`test_app`] but reading releases from `releases_url`, a stub a test
/// runs on a local port.
pub fn test_app_with_releases(releases_url: &str) -> TestApp {
    build_app_with(None, &[], |config| {
        config.releases_url = Some(releases_url.to_string());
    })
}

/// Like [`test_app`] but with a public address and an echo that names this
/// server's public IPv4, either of which a test may leave out.
pub fn test_app_served_at(web_url: Option<&str>, public_ip_url: Option<&str>) -> TestApp {
    build_app_with(None, &[], |config| {
        config.web_url = web_url.map(str::to_string);
        config.public_ip_url = public_ip_url.map(str::to_string);
    })
}

/// Like [`test_app`] but with HTTPS refused by the environment (`KROMA_HTTPS=0`).
pub fn test_app_without_https() -> TestApp {
    build_app_with(None, &[], |config| config.https_override = Some(false))
}

/// Like [`test_app`] but answering the origins the operator named.
pub fn test_app_allowing(origins: &[&str]) -> TestApp {
    build_app_with(None, &[], |config| {
        config.allowed_origins = origins.iter().map(ToString::to_string).collect();
    })
}

/// Like [`test_app`] but with a sign-in provider named by the environment.
pub fn test_app_with_sign_in_provider(provider: crate::config::ProviderEnv) -> TestApp {
    build_app_with(None, &[], |config| {
        config.sign_in_provider = Some(provider);
    })
}

/// Like [`test_app`] but installed as the Synology package, whose service
/// script starts the server again when it exits to restart.
pub fn test_app_as_package() -> TestApp {
    build_app_with(None, &[], |config| {
        let releases = config.data_dir.join("releases");
        std::fs::create_dir_all(&releases).expect("releases dir");
        config.self_update_dir = Some(releases);
        config.install = crate::config::Install::Synology;
    })
}

/// Like [`test_app`] but with a fake TMDB key, so handlers clear their
/// `require_tmdb_key` gate. Only request *unknown* ids: no network fetch happens.
pub fn test_app_with_tmdb() -> TestApp {
    build_app(Some("test-tmdb-key"), &[], None)
}

/// Like [`test_app`] but free to ask the metadata provider on its own. Only name
/// pictures already on disk: anything else goes to the network.
pub fn test_app_reading_provider_art() -> TestApp {
    build_app_with(None, &[], |config| config.tmdb_enrich = true)
}

/// Like [`test_app`] but with a built web SPA on the same origin, as the
/// single-binary deploy has. `files` are written verbatim under the served
/// directory; `_shell.html` is the client-side-routing fallback.
pub fn test_app_with_web(files: &[(&str, &str)]) -> TestApp {
    build_app(None, files, None)
}

fn build_app(tmdb_api_key: Option<&str>, web: &[(&str, &str)], relay_url: Option<&str>) -> TestApp {
    build_app_with(tmdb_api_key, web, |config| {
        if let Some(url) = relay_url {
            config.mail_relay_url = Some(url.to_string());
        }
    })
}

/// Like [`test_app`] but with `importers` answering the `importer` point, each
/// under the module id it was stubbed with.
pub fn test_app_with_importers(importers: Point) -> TestApp {
    let answering = Answering {
        importers,
        ..Answering::nobody()
    };
    build_app_answering(None, &[], |_| {}, answering)
}

/// Like [`test_app`] but with `home_rows` answering the `home-row` point, each
/// module under the id it was stubbed with.
pub fn test_app_with_home_rows(home_rows: Point) -> TestApp {
    let answering = Answering {
        home_rows,
        ..Answering::nobody()
    };
    build_app_answering(None, &[], |_| {}, answering)
}

/// Like [`test_app`] but with `embedder` answering the `embedder` point.
pub fn test_app_with_embedder(embedder: Point) -> TestApp {
    let answering = Answering {
        embedder,
        ..Answering::nobody()
    };
    build_app_answering(None, &[], |_| {}, answering)
}

struct Answering {
    embedder: Point,
    importers: Point,
    home_rows: Point,
}

impl Answering {
    fn nobody() -> Self {
        Self {
            embedder: Point::absent("embedder"),
            importers: Point::absent(kroma_engine::services::importers::POINT),
            home_rows: Point::absent(kroma_engine::services::home_rows::POINT),
        }
    }
}

fn build_app_with(
    tmdb_api_key: Option<&str>,
    web: &[(&str, &str)],
    configure: impl FnOnce(&mut Config),
) -> TestApp {
    build_app_answering(tmdb_api_key, web, configure, Answering::nobody())
}

fn build_app_answering(
    tmdb_api_key: Option<&str>,
    web: &[(&str, &str)],
    configure: impl FnOnce(&mut Config),
    answering: Answering,
) -> TestApp {
    let tmp = unique_data_dir();
    let data_dir = tmp.path().to_path_buf();
    let db = db::testing::empty_at(&data_dir.join("kroma.db"));

    let mut config = test_config(data_dir.clone());
    config.tmdb_api_key = tmdb_api_key.map(str::to_string);
    configure(&mut config);
    if !web.is_empty() {
        let web_dir = data_dir.join("web");
        for (name, contents) in web {
            let path = web_dir.join(name);
            std::fs::create_dir_all(path.parent().expect("web file parent")).expect("web dir");
            std::fs::write(path, contents).expect("write web file");
        }
        config.web_dir = Some(web_dir);
    }
    let settings = Settings::load(&db);
    let supervisor = test_supervisor(&data_dir);
    let parts = Parts {
        config,
        ffprobe: Ffprobe::absent(),
        db: db.clone(),
        settings,
    };
    let mut wiring = wiring(&supervisor, &parts);
    wiring.services.extend(services_answering(
        &supervisor,
        answering.importers,
        answering.home_rows,
    ));
    let state = AppState::new(
        parts.config,
        parts.ffprobe,
        parts.db,
        parts.settings,
        answering.embedder,
        wiring,
    );

    let data = crate::services::demo::demo_data();
    db::sync_all(&db, &data.libraries, &data.shows, &data.items, &data.mtimes).expect("seed demo");
    state.search.reindex_from_db(&db).expect("reindex search");

    // No delivery task: it would need a runtime that a plain `#[test]` does not have.
    let subscriptions = std::sync::Arc::new(crate::api::host_events::Subscriptions::default());
    let app = crate::api::router(state.clone(), supervisor.clone());
    let seam = crate::api::seam::router(state.clone(), supervisor.clone(), subscriptions);

    let (user_id, token) = seed_session(&state, "owner@test.dev", "owner", &Permission::all());
    TestApp {
        app,
        seam,
        state,
        token,
        user_id,
        supervisor,
        _data_dir: tmp,
    }
}

/// Create a user with `perms`, an access token, and a live session bound to it
/// (so `GET /auth/me/sessions` lists a device). Returns `(user_id, bearer)`.
pub fn seed_session(
    state: &SharedState,
    email: &str,
    username: &str,
    perms: &[Permission],
) -> (String, String) {
    let user =
        db::create_user(&state.db, email, username, "test-hash", perms).expect("create user");
    signed_in_once(state, user.id)
}

/// Like [`seed_session`] but stores a real PBKDF2 hash of `password`, so
/// password-verifying endpoints (change-password) can be driven end to end (the
/// plain `seed_session` stores a sentinel hash that never matches).
pub fn seed_session_pw(
    state: &SharedState,
    email: &str,
    username: &str,
    password: &str,
    perms: &[Permission],
) -> (String, String) {
    let hash = crate::services::auth::hash_password(password);
    let user = db::create_user(&state.db, email, username, &hash, perms).expect("create user");
    signed_in_once(state, user.id)
}

fn signed_in_once(state: &SharedState, user_id: String) -> (String, String) {
    let n = SEQ.fetch_add(1, Ordering::Relaxed);
    let access = format!("access-{}-{n}", std::process::id());
    let device = db::DeviceHints {
        user_agent: Some("integration-test".to_string()),
        language: Some("fr".to_string()),
        ..Default::default()
    };
    db::create_access_token(&state.db, &access, &user_id, FUTURE, true, &device)
        .expect("create access token");
    let token = format!("session-{}-{n}", std::process::id());
    db::create_session(&state.db, &token, &user_id, FUTURE, Some(&access)).expect("create session");
    (user_id, token)
}

impl TestApp {
    /// Runs `script` on the live database, to reshape it out from under the app.
    pub fn sql(&self, script: &str) {
        let conn = self.state.db.get().expect("a connection");
        conn.execute_batch(script).expect("reshape the database");
    }

    /// An account that may only watch, signed in: its id and its session.
    pub fn member(&self, name: &str) -> (String, String) {
        self.account(name, &[Permission::Playback])
    }

    /// Like [`TestApp::member`], with a password it can sign in with.
    pub fn member_with(&self, name: &str, password: &str) -> (String, String) {
        let email = format!("{name}@test.dev");
        seed_session_pw(&self.state, &email, name, password, &[Permission::Playback])
    }

    /// An account holding `rights`, signed in: its id and its session.
    pub fn account(&self, name: &str, rights: &[Permission]) -> (String, String) {
        seed_session(&self.state, &format!("{name}@test.dev"), name, rights)
    }
}

/// A title backed by real bytes on disk, alongside the demo catalogue, so the
/// byte routes can answer something a demo entry cannot. Returns its item id.
pub fn seed_playable_item(state: &SharedState, title: &str, bytes: &[u8]) -> String {
    let data = crate::services::demo::demo_data();
    let mut item = data
        .items
        .iter()
        .find(|i| i.show_id.is_none())
        .cloned()
        .expect("a demo movie to stand in for");
    let path = state.config.data_dir.join(format!("{title}.mp4"));
    std::fs::write(&path, bytes).expect("write media file");
    let abs = path.to_string_lossy().into_owned();

    item.id = crate::services::scan::short_hash(&abs);
    item.title = title.to_string();
    item.abs_path = Some(abs.clone());
    let mut file = item.files[0].clone();
    file.id = crate::services::scan::short_hash(&format!("{abs}|file"));
    file.abs_path = Some(abs);
    file.size = Some(bytes.len() as u64);
    item.default_file_id = Some(file.id.clone());
    item.files = vec![file];

    let mut items = data.items.clone();
    items.push(item.clone());
    db::sync_all(
        &state.db,
        &data.libraries,
        &data.shows,
        &items,
        &data.mtimes,
    )
    .expect("seed a playable item");
    item.id
}

/// The media ticket a session's device would be handed, for driving the byte
/// routes the way a `<video>` element does.
pub fn media_ticket_for(state: &SharedState, session_token: &str) -> String {
    let device = db::session_device_id(&state.db, session_token)
        .expect("read session device")
        .expect("a session minted from an access token");
    crate::services::media_ticket::mint(&state.media_ticket_key, &device, now_secs())
}

/// Mint a bare access token (no session) with the given `pin_verified` flag,
/// so a test can drive `POST /auth/token` through the PIN gate.
pub fn seed_access_token(state: &SharedState, user_id: &str, pin_verified: bool) -> String {
    let n = SEQ.fetch_add(1, Ordering::Relaxed);
    let access = format!("raw-access-{}-{n}", std::process::id());
    db::create_access_token(
        &state.db,
        &access,
        user_id,
        FUTURE,
        pin_verified,
        &db::DeviceHints {
            user_agent: Some("integration-test".to_string()),
            language: Some("fr".to_string()),
            ..Default::default()
        },
    )
    .expect("create access token");
    access
}

/// Add a library definition of a specific `kind` to the settings store, without
/// triggering `library.scan`. Returns the new library id.
pub fn seed_library_kind(state: &SharedState, name: &str, kind: &str) -> String {
    let mut defs = settings::library_defs(&state.settings, &state.config).expect("library list");
    let id = format!("lib-{}", SEQ.fetch_add(1, Ordering::Relaxed));
    defs.push(LibraryDef {
        id: id.clone(),
        name: name.into(),
        kind: kind.into(),
        folders: Vec::new(),
        auto_scan: true,
    });
    settings::set_library_defs(&state.settings, &state.db, &defs);
    id
}

/// Add a library definition to the settings store, without the background
/// rescan. Returns the new library id.
pub fn seed_library(state: &SharedState, name: &str) -> String {
    let mut defs = settings::library_defs(&state.settings, &state.config).expect("library list");
    let id = format!("lib-{}", SEQ.fetch_add(1, Ordering::Relaxed));
    defs.push(LibraryDef {
        id: id.clone(),
        name: name.into(),
        kind: "movies".into(),
        folders: Vec::new(),
        auto_scan: true,
    });
    settings::set_library_defs(&state.settings, &state.db, &defs);
    id
}

/// Narrow an account to the named libraries, as `PATCH /admin/users/:id` does.
pub fn grant_libraries(state: &SharedState, user_id: &str, libraries: &[String]) {
    db::set_user_libraries(
        &state.db,
        user_id,
        &crate::model::LibraryScope::Only(libraries.to_vec()),
    )
    .expect("grant libraries");
}

/// The demo catalogue's library ids, `(movies, shows)`.
pub fn demo_library_ids() -> (String, String) {
    let libs = crate::services::demo::demo_data().libraries;
    let id_of = |kind| {
        libs.iter()
            .find(|l| l.kind == kind)
            .map(|l| l.id.clone())
            .unwrap_or_else(|| panic!("demo library {kind:?} not found"))
    };
    (
        id_of(crate::model::LibraryKind::Movies),
        id_of(crate::model::LibraryKind::Shows),
    )
}

/// A demo item id by title, so tests can hit `/items/:id` without first listing.
pub fn demo_item_id(title: &str) -> String {
    crate::services::demo::demo_data()
        .items
        .into_iter()
        .find(|i| i.title == title)
        .map(|i| i.id)
        .unwrap_or_else(|| panic!("demo item not found: {title}"))
}

/// A demo show id by title.
pub fn demo_show_id(title: &str) -> String {
    crate::services::demo::demo_data()
        .shows
        .into_iter()
        .find(|s| s.title == title)
        .map(|s| s.id)
        .unwrap_or_else(|| panic!("demo show not found: {title}"))
}

/// An echo service on loopback that answers every request with `address`, the
/// way the one behind `KROMA_PUBLIC_IP_URL` names a house's public address.
pub async fn echo_answering(address: &'static str) -> String {
    let app = axum::Router::new().route("/", axum::routing::get(move || async move { address }));
    let base = stub_service(app).await;
    format!("{base}/")
}

/// Another service the server talks to, `app` answering on loopback. Returns the
/// address it is reached at, with no path.
pub async fn stub_service(app: Router) -> String {
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    tokio::spawn(async move {
        let _ = axum::serve(listener, app).await;
    });
    format!("http://{addr}")
}
