#![allow(dead_code)]

use std::sync::{Arc, Mutex};

use axum::body::Body;
use axum::http::{Request, StatusCode, request};
use kroma_module_host::testing::StubHost;
use kroma_module_host::{
    NetworkAction, NetworkAnswer, NetworkAsk, NetworkFlow, NetworkPolicy, NetworkPolicyOf,
    SettingReach, SettingReachOf,
};
use kroma_module_supervisor::{INSTALLED_DIR, Supervisor, SupervisorConfig};
use tower::ServiceExt;

pub mod settings;

/// The token every module shares, which authenticates a caller without naming it.
pub const FABRIC: &str = "fabric-host-token";

pub const NOTHING_WITHHELD: SettingReachOf = SettingReachOf(|_| SettingReach::Declared);

/// A supervisor over a modules directory that removes itself, so a test can put a
/// manifest where the callback reads declarations from.
pub struct Modules {
    pub supervisor: Arc<Supervisor>,
    pub network: Arc<RecordingPolicy>,
    pub said: Arc<Mutex<Vec<String>>>,
    dir: kroma_testing::TempDir,
}

/// A network policy that answers `direct` under the rule `"stub"` and keeps
/// every ask and every flow, with the caller the callback named.
#[derive(Default)]
pub struct RecordingPolicy {
    pub asked: Mutex<Vec<(String, NetworkAsk)>>,
    pub flows: Mutex<Vec<(String, NetworkFlow)>>,
}

impl NetworkPolicy for RecordingPolicy {
    fn decide(&self, caller: &str, ask: &NetworkAsk) -> NetworkAnswer {
        self.asked
            .lock()
            .unwrap()
            .push((caller.to_string(), ask.clone()));
        NetworkAnswer {
            action: NetworkAction::Direct,
            proxy: None,
            rule: Some("stub".into()),
            reason: None,
            private_allowed: false,
        }
    }

    fn record_flows(&self, caller: &str, flows: Vec<NetworkFlow>) {
        let mut kept = self.flows.lock().unwrap();
        kept.extend(flows.into_iter().map(|flow| (caller.to_string(), flow)));
    }
}

impl Modules {
    pub fn new(tag: &str) -> Self {
        let dir = kroma_testing::temp_dir(tag);
        let said: Arc<Mutex<Vec<String>>> = Arc::default();
        let log = said.clone();
        let supervisor = Supervisor::new(SupervisorConfig {
            modules_dir: dir.path().to_path_buf(),
            core_port: 0,
            host_token: FABRIC.into(),
            db_path: dir.path().join("kroma.db"),
            data_dir: dir.path().to_path_buf(),
            server_version: "0.0.0-test".into(),
            core_schema: Default::default(),
            log_line: Some(Arc::new(move |id: &str, line: &str| {
                log.lock().unwrap().push(format!("{id}: {line}"));
            })),
        });
        Self {
            supervisor,
            network: Arc::default(),
            said,
            dir,
        }
    }

    /// Install `id` with the `settings` block it declares, as JSON, or `None` for a
    /// manifest that declares none.
    pub fn declaring(self, id: &str, settings: Option<&str>) -> Self {
        let settings = settings.map_or(serde_json::Value::Null, |s| {
            serde_json::from_str(s).unwrap()
        });
        self.installed(id, "settings", settings)
    }

    /// Install `id` with one more field in its manifest, none when `value` is null.
    pub fn installed(self, id: &str, field: &str, value: serde_json::Value) -> Self {
        let dir = self.dir.path().join(INSTALLED_DIR).join(id);
        std::fs::create_dir_all(&dir).unwrap();
        let mut manifest = serde_json::json!({
            "schemaVersion": kroma_module_manifest::MODULE_SCHEMA_VERSION,
            "id": id,
            "name": id,
            "version": "1.0.0",
        });
        if !value.is_null() {
            manifest[field] = value;
        }
        std::fs::write(dir.join("module.json"), manifest.to_string()).unwrap();
        self
    }

    pub fn token(&self, id: &str) -> String {
        self.supervisor.module_token(id)
    }

    pub fn router<S>(&self, reach: SettingReachOf) -> axum::Router<S>
    where
        S: kroma_module_host::HostCtx + Clone + Send + Sync + 'static,
    {
        kroma_module_supervisor::host_router::<S>(
            self.supervisor.clone(),
            reach,
            NetworkPolicyOf(self.network.clone()),
        )
    }

    pub async fn post(&self, uri: &str, token: Option<&str>, body: String) -> (StatusCode, String) {
        self.post_to(StubHost::new(), uri, token, body).await
    }

    pub async fn post_to(
        &self,
        host: StubHost,
        uri: &str,
        token: Option<&str>,
        body: String,
    ) -> (StatusCode, String) {
        let asked = asking("POST", uri, token)
            .header("content-type", "application/json")
            .body(Body::from(body))
            .unwrap();
        self.answer(NOTHING_WITHHELD, host, asked).await
    }

    pub async fn get(
        &self,
        host: StubHost,
        uri: &str,
        token: Option<&str>,
    ) -> (StatusCode, String) {
        let asked = asking("GET", uri, token).body(Body::empty()).unwrap();
        self.answer(NOTHING_WITHHELD, host, asked).await
    }

    pub async fn answer(
        &self,
        reach: SettingReachOf,
        host: StubHost,
        asked: Request<Body>,
    ) -> (StatusCode, String) {
        let res = self
            .router::<StubHost>(reach)
            .with_state(host)
            .oneshot(asked)
            .await
            .unwrap();
        let status = res.status();
        let bytes = axum::body::to_bytes(res.into_body(), 64 * 1024)
            .await
            .unwrap();
        (status, String::from_utf8(bytes.to_vec()).unwrap())
    }
}

/// A request to the callback, with `token` as the bearer.
pub fn asking(method: &str, uri: &str, token: Option<&str>) -> request::Builder {
    let asked = Request::builder().method(method).uri(uri);
    match token {
        Some(token) => asked.header("authorization", format!("Bearer {token}")),
        None => asked,
    }
}
