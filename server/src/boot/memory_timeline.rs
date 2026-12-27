//! Once a minute, the memory the kernel counts for the server, with what SQLite
//! and the modules hold of it, goes into the profiler's memory timeline.

use std::sync::Arc;
use std::time::Duration;

use kroma_module_supervisor::{ModuleMemory, Supervisor};
use kroma_perf::Counted;

const EVERY: Duration = Duration::from_secs(60);
const NAMED_MODULE_BYTES: u64 = 16 * 1024 * 1024;

/// Reads the memory on a timer for as long as the server runs.
pub fn spawn(supervisor: Arc<Supervisor>) {
    tokio::spawn(async move {
        let mut every = tokio::time::interval(EVERY);
        loop {
            every.tick().await;
            let supervisor = Arc::clone(&supervisor);
            let _ = tokio::task::spawn_blocking(move || note(&supervisor)).await;
        }
    });
}

fn note(supervisor: &Supervisor) {
    let Some(now) = Counted::now() else { return };
    let (sqlite, _) = kroma_perf::sqlite_held();
    kroma_perf::profiler().note_memory(&now, held(sqlite, supervisor.memory()));
}

fn held(sqlite: u64, modules: Vec<ModuleMemory>) -> Vec<(String, u64)> {
    let bytes = |module: &ModuleMemory| u64::try_from(module.bytes).unwrap_or(u64::MAX);
    let mut held = vec![
        ("sqlite".to_string(), sqlite),
        ("modules".to_string(), modules.iter().map(bytes).sum()),
    ];
    held.extend(
        modules
            .iter()
            .filter(|module| bytes(module) >= NAMED_MODULE_BYTES)
            .map(|module| (module.id.clone(), bytes(module))),
    );
    held
}

#[cfg(test)]
mod tests {
    use super::*;

    fn module(id: &str, bytes: usize) -> ModuleMemory {
        ModuleMemory {
            id: id.into(),
            instances: 1,
            bytes,
        }
    }

    #[test]
    fn the_modules_count_as_one_and_each_large_one_by_its_name() {
        let modules = vec![
            module("tv.kroma.vector", 108_199_936),
            module("tv.kroma.indexer", 2_818_048),
        ];

        let held = held(26_000_000, modules);

        assert_eq!(
            held,
            vec![
                ("sqlite".to_string(), 26_000_000),
                ("modules".to_string(), 111_017_984),
                ("tv.kroma.vector".to_string(), 108_199_936),
            ]
        );
    }

    fn readings() -> usize {
        kroma_perf::profiler()
            .export(kroma_perf::Window::Hour, serde_json::json!({}))
            .matches("\"type\":\"memory\"")
            .count()
    }

    #[tokio::test]
    async fn the_server_notes_its_memory_as_soon_as_it_starts_reading() {
        let _serial = crate::api::it_performance::SERIAL.lock().await;
        let config = kroma_config::Config::default();
        let supervisor = Supervisor::new(crate::boot::state::supervisor_config(
            &config,
            "token".into(),
        ));
        let before = readings();

        spawn(supervisor);

        let mut noted = false;
        for _ in 0..50 {
            tokio::time::sleep(Duration::from_millis(100)).await;
            noted = readings() > before;
            if noted {
                break;
            }
        }
        assert_eq!(noted, cfg!(target_os = "linux"));
    }
}
