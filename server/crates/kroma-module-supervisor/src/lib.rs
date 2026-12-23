//! The core side of the module system: runs each installed module, a WebAssembly
//! component, inside the server on a socket of its own, reverse-proxies to it,
//! and serves the `/api/_host/*` callback API.

use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::{Arc, RwLock};

use kroma_module_host::Contribution;
use kroma_module_manifest::{CoreSchema, ModuleManifest};
use serde_json::Value;

mod actions;
#[cfg(feature = "core")]
mod adopt;
mod asked;
#[cfg(unix)]
mod component;
mod core_ceiling;
#[cfg(unix)]
mod databases;
mod endpoint;
mod frontend;
#[cfg(unix)]
mod gateway;
mod host_api;
mod install;
mod layout;
mod lifecycle;
mod manifests;
mod notifications;
mod origin;
mod permissions;
mod post_json;
#[cfg(unix)]
mod private_folder;
mod program_env;
mod proxy;
mod registry;
mod refusals;
mod run_dir;
mod sockets;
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
pub use origin::{Accept, AsksForMore, BinStamp, Origin, Source};
pub use post_json::{post_json, JsonPost};
pub use proxy::proxy_to;
pub use sockets::{OwnPorts, SocketAsk, SocketRefused, SocketRules};
pub use registry::{sibling_url, verify_sha256, FetchProgress, DESCRIPTOR_PATH, MAX_BUNDLE_BYTES};

use lifecycle::Proc;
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
    pub reserved_ids: Vec<String>,
    pub server_version: String,
    pub core_schema: CoreSchema,
    pub log_line: Option<LogSink>,
}

pub struct Supervisor {
    cfg: SupervisorConfig,
    run: RunDir,
    procs: RwLock<HashMap<String, Proc>>,
    module_tokens: RwLock<HashMap<String, String>>,
    port_tokens: RwLock<HashMap<String, String>>,
    manifests_cache: RwLock<Option<Vec<ModuleManifest>>>,
    notifications_cache: RwLock<Option<Arc<Vec<kroma_module_host::ModuleNotifications>>>>,
    actions_cache: RwLock<Option<Arc<Vec<ModuleActions>>>>,
    #[cfg(any(test, feature = "testing"))]
    stand_ins: RwLock<HashMap<String, Endpoint>>,
    frontends: RwLock<frontend::FrontendCache>,
    // Short-TTL catalog cache: the admin flow sweeps EVERY registry from the
    // catalog view, the plan dialog (once per opt-in toggle) and the install
    // itself in quick succession; within the TTL they share one fetch.
    catalog_cache: RwLock<HashMap<String, (std::time::Instant, Value)>>,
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
    refusals: Refusals,
}

impl Supervisor {
    /// Builds the supervisor, first moving an install laid out before the host
    /// kept its own files apart from each module's data.
    pub fn new(cfg: SupervisorConfig) -> Arc<Self> {
        let supervisor = Arc::new(Self {
            run: RunDir::for_data_dir(&cfg.data_dir),
            cfg,
            procs: RwLock::new(HashMap::new()),
            module_tokens: RwLock::new(HashMap::new()),
            port_tokens: RwLock::new(HashMap::new()),
            manifests_cache: RwLock::new(None),
            notifications_cache: RwLock::new(None),
            actions_cache: RwLock::new(None),
            #[cfg(any(test, feature = "testing"))]
            stand_ins: RwLock::new(HashMap::new()),
            frontends: frontend::FrontendCache::new(),
            catalog_cache: RwLock::new(HashMap::new()),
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
            refusals: Refusals::default(),
        });
        supervisor.keep_installs_apart();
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

    /// Where `id` answers, while it runs.
    pub fn endpoint_of(&self, id: &str) -> Option<Endpoint> {
        let running = self.procs.read().unwrap().get(id).map(|p| p.endpoint.clone());
        running.or_else(|| self.stand_in_of(id))
    }

    #[cfg(any(test, feature = "testing"))]
    fn stand_in_of(&self, id: &str) -> Option<Endpoint> {
        self.stand_ins.read().unwrap().get(id).cloned()
    }

    #[cfg(not(any(test, feature = "testing")))]
    fn stand_in_of(&self, _id: &str) -> Option<Endpoint> {
        None
    }

    pub fn is_running(&self, id: &str) -> bool {
        self.procs.read().unwrap().contains_key(id)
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

    /// Every running module that contributes `point`, found by reading the
    /// installed manifests, as the core reaches it. Resolved per call, so a
    /// contributor that was just installed or restarted is picked up with
    /// nothing re-wired, and no caller anywhere names a module id.
    ///
    /// A manifest that declares the point but whose module is not running is
    /// passed over rather than answered with, so a second contributor still
    /// answers.
    ///
    /// A contribution built against a different MAJOR than the definer serves is
    /// skipped, and said so on that module's own log, rather than resolved to and
    /// failing a request an hour later. The definer is found from the point's own
    /// name, which is why a point carries one.
    pub fn contributions(&self, point: &str) -> Vec<Contribution> {
        self.answers(point, false)
    }

    fn answers(&self, point: &str, via_core: bool) -> Vec<Contribution> {
        let installed = self.installed_manifests();
        let defined_at = point_major(&installed, point);
        let mut out = Vec::new();
        for m in &installed {
            let answers: Vec<&kroma_module_manifest::Contribution> =
                m.contributes.iter().filter(|c| c.point == point).collect();
            if answers.is_empty() {
                continue;
            }
            let Some(live) = self.endpoint_of(&m.id) else {
                continue;
            };
            let base = self.peer_base(&m.id, &live, via_core);
            for answer in answers {
                if defined_at.is_some_and(|major| answer.version != major) {
                    self.say(
                        &m.id,
                        &format!(
                            "ERROR answers {point} at v{} but it is defined at v{}; not resolved",
                            answer.version,
                            defined_at.unwrap_or(0)
                        ),
                    );
                    continue;
                }
                out.push(Contribution {
                    module_id: m.id.clone(),
                    instance: answer.id.clone(),
                    base_url: base.clone(),
                    token: self.token_for_answer(&m.id, via_core),
                });
            }
        }
        out
    }

    fn token_for_answer(&self, id: &str, via_core: bool) -> String {
        if via_core {
            return String::new();
        }
        self.port_token(id)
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

/// The major the module that DEFINES `point` serves, or `None` when no installed
/// manifest defines it, in which case a contribution's version has nothing to be
/// checked against and is taken as given. A bare name (no `/`) is one of the
/// handful the CORE calls, which no manifest defines.
fn point_major(installed: &[ModuleManifest], point: &str) -> Option<u32> {
    let (definer, local) = point.split_once('/')?;
    installed
        .iter()
        .find(|m| m.id == definer)?
        .defines_points
        .iter()
        .find(|d| d.name == local)
        .map(|d| d.version)
}
