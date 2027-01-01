use std::sync::atomic::{AtomicBool, AtomicU32};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use kroma_http::egress::Gateway;
use kroma_module_manifest::{ComponentNeeds, MediaTool};
use kroma_wasm_host::{Limits, ModuleComponent, Preopen, SocketGrant};
use tokio::sync::Semaphore;

use super::Start;
use crate::asked::Watch;
use crate::component::database::ModuleDatabases;
use crate::component::files::ModuleFiles;
use crate::component::lan::ModuleLan;
use crate::component::media::ModuleMedia;
use crate::component::outside::Outside;
use crate::component::pool::{FirstStart, Pool, Readers};
use crate::component::programs::Programs;
use crate::component::sockets::socket_grant;
use crate::program_env::module_env;
use crate::HELPERS_DIR;

const DEFAULT_MEMORY_MIB: u32 = 512;
const DEFAULT_CPU_SECONDS: u32 = 60;
const MAX_INSTANCES: u32 = 16;
const CORE_DATABASE: &str = "/kroma/core.sqlite";
const LOG_FILTERS: [&str; 2] = ["KROMA_MODULE_LOG", "RUST_LOG"];

fn limits_of(needs: ComponentNeeds) -> Limits {
    Limits {
        memory_bytes: needs.memory_mib.unwrap_or(DEFAULT_MEMORY_MIB) as usize * 1024 * 1024,
        cpu_budget: Duration::from_secs(u64::from(
            needs.cpu_seconds.unwrap_or(DEFAULT_CPU_SECONDS),
        )),
    }
}

fn instances_of(needs: ComponentNeeds) -> u32 {
    needs.instances.unwrap_or(1).clamp(1, MAX_INSTANCES)
}

impl Start<'_> {
    pub(super) fn pool(&self, wasm: ModuleComponent, gateway: Gateway, held: Vec<Preopen>) -> Pool {
        Pool {
            module: self.id.to_string(),
            component: wasm,
            outside: Arc::new(self.outside(&gateway, &held)),
            env: self.env(),
            limits: limits_of(self.manifest.component),
            files: Arc::new(ModuleFiles::new(held.clone()).watched(self.watch())),
            databases: self.databases(),
            programs: self.programs(gateway),
            lan: ModuleLan::declared(self.id, &self.manifest),
            media: self.media(&held),
            sockets: self.sockets(),
            roots: held,
            idle: Mutex::new(Vec::new()),
            readers: Readers::default(),
            slots: Arc::new(Semaphore::new(1)),
            capacity: AtomicU32::new(1),
            instances: instances_of(self.manifest.component),
            lifetimes: self.supervisor.lifetimes(),
            port_token: self.supervisor.port_token(self.id),
            started_up: AtomicBool::new(false),
            primary_up: AtomicBool::new(false),
            first_start: FirstStart::default(),
            awake: AtomicBool::new(true),
            say: self.own_log(),
        }
    }

    fn watch(&self) -> Watch {
        Watch::over(self.id, self.supervisor.watching.get().cloned())
    }

    fn sockets(&self) -> Option<SocketGrant> {
        let rules = self.supervisor.sockets.get().cloned();
        socket_grant(&self.manifest, rules, self.wiring.network.0.clone())
    }

    fn outside(&self, gateway: &Gateway, roots: &[Preopen]) -> Outside {
        Outside {
            module: self.id.to_string(),
            token: self.token.clone(),
            host_socket: self.supervisor.host_socket(),
            gateway: gateway.clone(),
            network: self.wiring.network.0.clone(),
            no_network: self.has_no_network(),
            roots: roots.to_vec(),
            watch: self.watch(),
        }
    }

    fn env(&self) -> Vec<(String, String)> {
        let cfg = &self.supervisor.cfg;
        let data_dir = cfg.data_dir.to_string_lossy();
        let port_token = self.supervisor.port_token(self.id);
        let core_port = cfg.core_port.to_string();
        let set = [
            ("KROMA_MODULE_ID", self.id),
            ("KROMA_HOST_TOKEN", &port_token),
            ("KROMA_CORE_URL", "http://core"),
            ("KROMA_CORE_PORT", &core_port),
            ("KROMA_DB_PATH", CORE_DATABASE),
            ("KROMA_DATA_DIR", &data_dir),
            ("TMPDIR", "/tmp"),
        ];
        let filters = LOG_FILTERS
            .iter()
            .filter_map(|name| Some(((*name).to_string(), std::env::var(name).ok()?)));
        set.iter()
            .map(|(name, value)| ((*name).to_string(), (*value).to_string()))
            .chain(filters)
            .chain(module_env(&self.manifest))
            .collect()
    }

    fn databases(&self) -> Option<Arc<ModuleDatabases>> {
        let (storage, kept_in) = self.manifest.storage.as_ref().zip(self.kept_in.clone())?;
        Some(Arc::new(ModuleDatabases::new(
            self.id,
            self.supervisor.cfg.db_path.clone(),
            CORE_DATABASE,
            self.own_dir.clone(),
            kept_in,
            kroma_sqlite::Grant {
                read: storage.core.read.clone(),
                write: storage.core.write.clone(),
            },
        )))
    }

    fn programs(&self, gateway: Gateway) -> Arc<Programs> {
        let permissions = self.manifest.permissions.as_ref();
        let programs = Programs::new(
            self.id,
            self.own_dir.clone(),
            self.supervisor.cfg.data_dir.join(HELPERS_DIR).join(self.id),
            permissions.map(|p| p.run.clone()).unwrap_or_default(),
            self.manifest.helpers.clone(),
            gateway,
            self.first_party,
        );
        let programs = Arc::new(programs.watched(self.watch()));
        programs.reap_all_stale();
        programs
    }

    fn media(&self, roots: &[Preopen]) -> Option<Arc<ModuleMedia>> {
        let permissions = self.manifest.permissions.as_ref()?;
        let decodes = permissions.media.contains(&MediaTool::Decode);
        decodes.then(|| {
            let engine = self.supervisor.sound_engine();
            Arc::new(ModuleMedia::new(roots.to_vec(), engine))
        })
    }

    fn own_log(&self) -> Arc<dyn Fn(&str) + Send + Sync> {
        let log_line = self.supervisor.cfg.log_line.clone();
        let id = self.id.to_string();
        Arc::new(move |line: &str| {
            if let Some(log_line) = &log_line {
                log_line(&id, line);
            }
        })
    }
}
