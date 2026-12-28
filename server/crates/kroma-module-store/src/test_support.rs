use std::collections::{BTreeMap, HashMap};
use std::path::Path;
use std::sync::Arc;

use kroma_engine::infra::probe::Ffprobe;
use kroma_engine::point::Point;
use kroma_engine::services::settings::Settings;
use kroma_engine::state::{AppState, ModuleWiring, SharedState};
use kroma_module_supervisor::{Supervisor, SupervisorConfig};
use kroma_testing::TempDir;
use serde_json::Value;

use crate::catalog::{self, Artifact, CatalogModule};

pub struct TestApp {
    pub state: SharedState,
    pub supervisor: Arc<Supervisor>,
    _data_dir: TempDir,
}

pub fn test_app() -> TestApp {
    let data_dir = kroma_testing::temp_dir("store");
    let supervisor = test_supervisor(data_dir.path());
    let state = test_state(data_dir.path(), &supervisor);
    TestApp {
        state,
        supervisor,
        _data_dir: data_dir,
    }
}

/// The torrents module as a catalog offers it, at `version`.
pub fn offered(version: &str) -> CatalogModule {
    published("tv.kroma.torrents", version)
}

/// `id` as a catalog offers it, with something to install.
pub fn published(id: &str, version: &str) -> CatalogModule {
    CatalogModule {
        artifacts: vec![Artifact {
            target: None,
            url: "https://x/m.kmod".into(),
            size: Some(10),
            sha256: Some("00".into()),
            signature: None,
        }],
        ..catalog::test_module(id, version)
    }
}

pub fn installed_module(t: &TestApp, id: &str, extra: &str) {
    let dir = t
        .state
        .config
        .data_dir
        .join(kroma_module_supervisor::INSTALLED_DIR)
        .join(id);
    std::fs::create_dir_all(&dir).unwrap();
    let schema = kroma_module_manifest::MODULE_SCHEMA_VERSION;
    let manifest = format!(
        r#"{{ "schemaVersion": {schema}, "id": "{id}", "name": "Stub", "version": "1.0.0"{extra} }}"#
    );
    std::fs::write(dir.join("module.json"), manifest).unwrap();
}

pub fn store_settings(t: &TestApp, values: &[(&str, Value)]) {
    let patch = values.iter().map(|(k, v)| (k.to_string(), v.clone()));
    t.state
        .settings
        .set_patch(&t.state.db, BTreeMap::from_iter(patch));
}

fn test_supervisor(data_dir: &Path) -> Arc<Supervisor> {
    Supervisor::new(SupervisorConfig {
        modules_dir: data_dir.join("modules"),
        core_port: 0,
        host_token: "test-host-token".into(),
        db_path: data_dir.join("kroma.db"),
        data_dir: data_dir.to_path_buf(),
        server_version: "0.0.0-test".into(),
        core_schema: crate::core_schema().clone(),
        log_line: None,
    })
}

fn test_state(data_dir: &Path, supervisor: &Arc<Supervisor>) -> SharedState {
    let db = kroma_db::init(&data_dir.join("kroma.db")).expect("init db");
    let settings = Settings::load(&db);
    let config = kroma_config::Config {
        host: "127.0.0.1".into(),
        data_dir: data_dir.to_path_buf(),
        ..Default::default()
    };
    let wiring = ModuleWiring {
        services: HashMap::from([(
            std::any::TypeId::of::<Supervisor>(),
            supervisor.clone() as Arc<dyn std::any::Any + Send + Sync>,
        )]),
        jobs: &[],
        contributions: Arc::new(|_| Vec::new()),
        official_modules: Arc::new(Vec::new),
        permissions: Arc::new(|_| None),
        network_providers: Arc::new(Vec::new),
        network_listeners: Arc::new(Vec::new),
    };
    let embedder = Point::absent("embedder");
    AppState::new(config, Ffprobe::absent(), db, settings, embedder, wiring)
}
