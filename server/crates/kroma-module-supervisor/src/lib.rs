//! The core side of the module system: runs each installed module, a WebAssembly
//! component, inside the server on a socket of its own, reverse-proxies to it,
//! and serves the `/api/_host/*` callback API.

use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::atomic::AtomicBool;
use std::sync::{Arc, RwLock};

use kroma_module_manifest::{CoreSchema, ModuleManifest};

mod actions;
#[cfg(feature = "core")]
mod adopt;
mod asked;
#[cfg(unix)]
mod component;
mod core_ceiling;
#[cfg(unix)]
mod databases;
#[cfg(unix)]
mod doors;
mod endpoint;
mod frontend;
#[cfg(unix)]
mod gateway;
mod host_api;
mod install;
pub mod installed;
mod layout;
mod lifecycle;
mod manifests;
mod notifications;
mod origin;
mod permissions;
mod points;
mod post_json;
#[cfg(unix)]
mod private_folder;
mod program_env;
mod proxy;
mod registry;
mod refusals;
mod run_dir;
mod shipped;
mod sockets;
mod sound;
mod startup;
#[cfg(test)]
mod test_support;
#[cfg(all(unix, any(test, feature = "testing")))]
pub mod testing;
mod tokens;
mod watch;

pub use actions::ModuleActions;
#[cfg(unix)]
pub use asked::{Asked, AskedSink};
pub use component::{FolderRoots, Folders, ModuleMemory};
pub use endpoint::Endpoint;
pub use frontend::Frontend;
pub use host_api::host_router;
pub use install::Inspected;
pub use origin::{Accept, AsksForMore, BinStamp, DataTooNew, Origin, Source};
pub use post_json::{post_json, JsonPost};
pub use proxy::proxy_to;
pub use shipped::Shipped;
pub use sockets::{OwnPorts, SocketAsk, SocketRefused, SocketRules};
pub use sound::SoundEngine;
pub use registry::{sibling_url, Age, verify_sha256, FetchProgress, DESCRIPTOR_PATH, MAX_BUNDLE_BYTES};

use lifecycle::{Proc, Turns};
use manifests::check_manifest_schema;
use refusals::Refusals;
use run_dir::RunDir;

pub const MODULE_COMPONENT: &str = "module.wasm";
pub const MODULE_STORE: &str = "module.sqlite";
/// Under the data directory, what the host installed of each module and reads to
/// decide what it may do: its manifest, origin record, component and compiled
/// copy, frontend, icon and catalogs. No module holds it. A module's own data
/// stays in `modules/<id>`.
pub const INSTALLED_DIR: &str = "installed";
const NATIVE_BINARY: &str = "module";
const HELPERS_DIR: &str = "helpers";
const LOCALES_DIR: &str = "locales";
const STAGING_PREFIX: &str = ".staging-";
const PREVIOUS_PREFIX: &str = ".previous-";
const COMPILED_COPY_FILES: [&str; 2] = ["module.cwasm", "module.stamp"];

/// Where a module's own log lines go, as `(module_id, line)`. `None` drops them.
pub type LogSink = Arc<dyn Fn(&str, &str) + Send + Sync>;

/// Whether the operator wants an installed module running, asked by its id.
pub type Enabled = Arc<dyn Fn(&str) -> bool + Send + Sync>;

#[derive(Clone)]
pub struct SupervisorConfig {
    pub modules_dir: PathBuf,
    pub core_port: u16,
    pub host_token: String,
    pub db_path: PathBuf,
    pub data_dir: PathBuf,
    pub server_version: String,
    pub core_schema: CoreSchema,
    pub log_line: Option<LogSink>,
}

pub struct Supervisor {
    cfg: SupervisorConfig,
    run: RunDir,
    procs: RwLock<HashMap<String, Proc>>,
    turns: Turns,
    closing: AtomicBool,
    #[cfg(unix)]
    doors: doors::Doors,
    module_tokens: RwLock<HashMap<String, String>>,
    port_tokens: RwLock<HashMap<String, String>>,
    manifests_cache: RwLock<Option<Vec<ModuleManifest>>>,
    notifications_cache: RwLock<Option<Arc<Vec<kroma_module_host::ModuleNotifications>>>>,
    actions_cache: RwLock<Option<Arc<Vec<ModuleActions>>>>,
    #[cfg(any(test, feature = "testing"))]
    stand_ins: RwLock<HashMap<String, Endpoint>>,
    frontends: RwLock<frontend::FrontendCache>,
    shipped: shipped::ShippedCache,
    documents: registry::Documents,
    registry_clients: registry::Clients,
    #[cfg(unix)]
    gateway: gateway::Slot,
    #[cfg(unix)]
    wasm: component::WasmHosts,
    #[cfg(unix)]
    lifetimes: RwLock<component::Lifetimes>,
    watching: std::sync::OnceLock<AskedSink>,
    sockets: std::sync::OnceLock<Arc<dyn SocketRules>>,
    own_ports: std::sync::OnceLock<OwnPorts>,
    enabled: std::sync::OnceLock<Enabled>,
    sound_engine: std::sync::OnceLock<SoundEngine>,
    refusals: Refusals,
    replacing: RwLock<()>,
}

impl Supervisor {
    /// Builds the supervisor, first moving an install laid out before the host
    /// kept its own files apart from each module's data, and settling an install
    /// the server stopped in the middle of.
    pub fn new(cfg: SupervisorConfig) -> Arc<Self> {
        let supervisor = Arc::new(Self {
            run: RunDir::for_data_dir(&cfg.data_dir),
            cfg,
            procs: RwLock::new(HashMap::new()),
            turns: Turns::default(),
            closing: AtomicBool::new(false),
            #[cfg(unix)]
            doors: doors::Doors::default(),
            module_tokens: RwLock::new(HashMap::new()),
            port_tokens: RwLock::new(HashMap::new()),
            manifests_cache: RwLock::new(None),
            notifications_cache: RwLock::new(None),
            actions_cache: RwLock::new(None),
            #[cfg(any(test, feature = "testing"))]
            stand_ins: RwLock::new(HashMap::new()),
            frontends: frontend::FrontendCache::new(),
            shipped: shipped::ShippedCache::default(),
            documents: registry::Documents::default(),
            registry_clients: registry::Clients::default(),
            #[cfg(unix)]
            gateway: gateway::Slot::new(),
            #[cfg(unix)]
            wasm: component::WasmHosts::default(),
            #[cfg(unix)]
            lifetimes: RwLock::new(component::Lifetimes::DEFAULT),
            watching: std::sync::OnceLock::new(),
            sockets: std::sync::OnceLock::new(),
            own_ports: std::sync::OnceLock::new(),
            enabled: std::sync::OnceLock::new(),
            sound_engine: std::sync::OnceLock::new(),
            refusals: Refusals::default(),
            replacing: RwLock::new(()),
        });
        supervisor.keep_installs_apart();
        supervisor.finish_interrupted_installs();
        supervisor
    }

    /// Sends every program and file a module asks the host for to `sink`, from
    /// the next module started. Set once: a later call changes nothing.
    pub fn watch(&self, sink: AskedSink) {
        let _ = self.watching.set(sink);
    }

    fn own_dir(&self, id: &str) -> PathBuf {
        self.cfg.modules_dir.join(id)
    }

    fn installed_root(&self) -> PathBuf {
        self.cfg.data_dir.join(INSTALLED_DIR)
    }

    fn installed_dir(&self, id: &str) -> PathBuf {
        self.installed_root().join(id)
    }

    /// Move any table `id` declared as its own out of the core database and into
    /// its own file, before the component that will read it starts. Best-effort:
    /// a failure leaves the rows in the core database and is logged, because a
    /// module that starts without its old rows is worse than one that starts late.
    #[cfg(feature = "core")]
    fn adopt_declared_tables(
        &self,
        id: &str,
        storage: Option<&kroma_module_manifest::Storage>,
        databases: &std::path::Path,
    ) {
        let Some(tables) = storage
            .map(|s| s.adopt.as_slice())
            .filter(|t| !t.is_empty())
        else {
            return;
        };
        let store = databases.join(MODULE_STORE);
        let moved = kroma_db::init(&self.cfg.db_path)
            .and_then(|pool| pool.get())
            .and_then(|conn| adopt::adopt_tables(&conn, &store, tables));
        match moved {
            Ok(0) => {}
            Ok(n) => self.say(
                id,
                &format!("INFO moved {n} table(s) into this module's own database"),
            ),
            Err(error) => {
                tracing::error!(module = %id, error = %format!("{error:#}"), "table adoption failed");
                self.say(
                    id,
                    "ERROR could not move this module's tables out of the core database",
                );
            }
        }
    }

    #[cfg(not(feature = "core"))]
    fn adopt_declared_tables(
        &self,
        _id: &str,
        _storage: Option<&kroma_module_manifest::Storage>,
        _databases: &std::path::Path,
    ) {
    }

    /// A lifecycle line in the module's OWN log stream. `tracing` would file it
    /// under the core, where nobody looking at that module would find it: a
    /// restart has to read as one story next to the module's own output.
    fn say(&self, id: &str, line: &str) {
        if let Some(log_line) = &self.cfg.log_line {
            log_line(id, line);
        }
    }

    /// Where `id` answers, while it runs and from the moment a call to it waits
    /// for it to start.
    pub fn endpoint_of(&self, id: &str) -> Option<Endpoint> {
        self.expected_at(id)
            .or_else(|| self.procs.read().unwrap().get(id).map(|p| p.endpoint.clone()))
            .or_else(|| self.stand_in_of(id))
    }

    #[cfg(unix)]
    fn expected_at(&self, id: &str) -> Option<Endpoint> {
        self.doors.endpoint_of(id)
    }

    #[cfg(not(unix))]
    fn expected_at(&self, _id: &str) -> Option<Endpoint> {
        None
    }

    #[cfg(any(test, feature = "testing"))]
    fn stand_in_of(&self, id: &str) -> Option<Endpoint> {
        self.stand_ins.read().unwrap().get(id).cloned()
    }

    #[cfg(not(any(test, feature = "testing")))]
    fn stand_in_of(&self, _id: &str) -> Option<Endpoint> {
        None
    }

    /// Whether `id` runs, or is coming up behind a socket that already takes its
    /// calls.
    pub fn is_running(&self, id: &str) -> bool {
        self.expected_at(id).is_some() || self.procs.read().unwrap().contains_key(id)
    }

    /// Every running module and where it answers, by id.
    pub fn running(&self) -> Vec<(String, Endpoint)> {
        let mut running: Vec<(String, Endpoint)> = self
            .procs
            .read()
            .unwrap()
            .iter()
            .map(|(id, proc)| (id.clone(), proc.endpoint.clone()))
            .collect();
        running.sort_by(|a, b| a.0.cmp(&b.0));
        running
    }

    pub fn host_token(&self) -> &str {
        &self.cfg.host_token
    }

    /// What `id` declared under `settings`, or `None` when it declared nothing,
    /// which reaches no setting.
    pub fn settings_scope(&self, id: &str) -> Option<kroma_module_manifest::SettingsScope> {
        self.installed_manifests()
            .into_iter()
            .find(|m| m.id == id)?
            .settings
    }
}
