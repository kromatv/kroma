//! Assembling the running state: the module supervisor, and the `AppState`
//! everything else hangs off.

use std::sync::Arc;

use kroma_config::Config;
use kroma_db::Pool;
use kroma_engine::infra::logbuf::LOG_BUFFER;
use kroma_engine::point::Point;
use kroma_engine::services::settings::Settings;
use kroma_engine::state::{AppState, SharedState};
use kroma_module_supervisor::{Supervisor, SupervisorConfig};
use rand::RngExt;

use super::wiring::wiring;
use super::{profiling, startup};

const HOST_TOKEN_CHARS: usize = 32;

/// What the boot has read, opened and found by the time the state is built.
pub struct Parts {
    pub config: Config,
    pub ffprobe_available: bool,
    pub db: Pool,
    pub settings: Settings,
}

impl Parts {
    /// Say what this server is, then open its database and read its settings.
    /// Profiling goes in first, so it sees the first statement.
    pub fn open(config: Config) -> anyhow::Result<Self> {
        let ffprobe_available = startup::announce(&config);
        profiling::install();
        let db = startup::open_db(&config)?;
        let settings = Settings::load(&db);
        Ok(Self {
            config,
            ffprobe_available,
            db,
            settings,
        })
    }
}

/// Build the supervisor and the app state, and put this process's outbound
/// calls under its network policy.
pub fn build(parts: Parts) -> (SharedState, Arc<Supervisor>) {
    let (state, supervisor) = assembled(parts);
    if let Err(error) = state.network.install() {
        tracing::error!("the network policy could not be installed: {error:#}");
    }
    (state, supervisor)
}

fn assembled(parts: Parts) -> (SharedState, Arc<Supervisor>) {
    let supervisor = Supervisor::new(supervisor_config(&parts.config, host_token()));
    let wiring = wiring(&supervisor, &parts);
    let embedder = Point::new("embedder", wiring.contributions.clone());
    let state = AppState::new(
        parts.config,
        parts.ffprobe_available,
        parts.db,
        parts.settings,
        embedder,
        wiring,
    );
    (state, supervisor)
}

// Authenticates the callbacks a module makes back into the core.
fn host_token() -> String {
    rand::rng()
        .sample_iter(rand::distr::Alphanumeric)
        .take(HOST_TOKEN_CHARS)
        .map(char::from)
        .collect()
}

pub(super) fn supervisor_config(config: &Config, host_token: String) -> SupervisorConfig {
    SupervisorConfig {
        modules_dir: config.data_dir.join("modules"),
        core_port: config.port,
        host_token,
        db_path: config.db_path(),
        data_dir: config.data_dir.clone(),
        // An in-core backend can't be shadowed by an installed `.kmod` of the
        // same id (two live backends); installed-only modules are not reserved.
        reserved_ids: kroma_module_kernel::backend_ids(),
        server_version: crate::VERSION.to_string(),
        core_schema: kroma_module_store::core_schema().clone(),
        log_line: Some(Arc::new(|id: &str, line: &str| {
            println!("[{id}] {line}");
            LOG_BUFFER.push_module_line(id, line);
        })),
    }
}

#[cfg(test)]
mod tests {
    use kroma_testing::TempDir;

    use super::*;
    use crate::boot::transcriber::TranscriberClient;

    fn first_boot() -> (TempDir, SharedState, Arc<Supervisor>) {
        let dir = kroma_testing::temp_dir("boot-state");
        let config = Config {
            data_dir: dir.path().to_path_buf(),
            ..Config::default()
        };
        let db = kroma_db::init(&config.db_path()).unwrap();
        let settings = Settings::load(&db);
        let (state, supervisor) = assembled(Parts {
            config,
            ffprobe_available: false,
            db,
            settings,
        });
        (dir, state, supervisor)
    }

    #[test]
    fn a_module_is_checked_against_the_version_this_binary_reports() {
        let config = Config::default();

        let supervisor = supervisor_config(&config, "token".into());

        assert_eq!(supervisor.server_version, crate::VERSION);
    }

    #[test]
    fn a_module_is_checked_against_the_core_schema_this_binary_carries() {
        let config = Config::default();

        let supervisor = supervisor_config(&config, "token".into());

        assert_eq!(supervisor.core_schema, *kroma_module_store::core_schema());
        assert!(supervisor.core_schema.tables.contains_key("downloads"));
    }

    #[test]
    fn a_module_s_output_reaches_the_log_viewer_under_its_id() {
        let supervisor = supervisor_config(&Config::default(), "token".into());

        (supervisor.log_line.expect("a log sink"))("tv.kroma.state-test", "hello");

        assert!(LOG_BUFFER
            .sources()
            .iter()
            .any(|source| source.contains("tv.kroma.state-test")));
    }

    #[test]
    fn a_first_boot_works_out_of_the_data_folder_with_no_module_answering() {
        let (dir, state, _supervisor) = first_boot();

        let transcriber = kroma_module_host::service::<TranscriberClient>(&*state);

        assert!(state.config.db_path().starts_with(dir.path()));
        assert!(!state.embedder.live());
        assert!(!transcriber.expect("a client for the transcriber").available());
    }

    #[test]
    fn every_boot_draws_a_new_token_for_the_modules() {
        let tokens = [host_token(), host_token()];

        assert!(tokens.iter().all(|token| token.len() == HOST_TOKEN_CHARS));
        assert_ne!(tokens[0], tokens[1]);
    }
}
