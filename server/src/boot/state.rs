//! Assembling the running state: the module supervisor, and the `AppState`
//! everything else hangs off.

use std::sync::Arc;

use kroma_config::Config;
use kroma_db::{Draft, Pool};
use kroma_engine::infra::logbuf::LOG_BUFFER;
use kroma_engine::infra::probe::Ffprobe;
use kroma_engine::point::Point;
use kroma_engine::services::settings::Settings;
use kroma_engine::state::{AppState, SharedState};
use kroma_module_supervisor::{Supervisor, SupervisorConfig};
use rand::RngExt;

use super::warm::FirstPass;
use super::wiring::wiring;
use super::{profiling, startup};

const HOST_TOKEN_CHARS: usize = 32;

/// What the boot has read, opened and found by the time the state is built.
pub struct Parts {
    pub config: Config,
    pub ffprobe: Ffprobe,
    pub db: Pool,
    pub settings: Settings,
}

impl Parts {
    /// Say what this server is, then open its database and read its settings.
    /// Profiling goes in first, so it sees the first statement. The copy of the
    /// database from before an upgrade waits for `first` to be over.
    pub fn open(config: Config, first: &FirstPass) -> anyhow::Result<Self> {
        startup::announce(&config);
        profiling::install();
        let (db, copy) = startup::open_db(&config)?;
        copy.map(|copy| tokio::spawn(keep_after(first.clone(), copy)));
        let settings = Settings::load(&db);
        Ok(Self {
            config,
            ffprobe: Ffprobe::default(),
            db,
            settings,
        })
    }
}

async fn keep_after(first: FirstPass, copy: Draft) {
    first.over().await;
    let keep = move || kroma_perf::job("database.copy", || copy.keep());
    if let Ok(Err(error)) = tokio::task::spawn_blocking(keep).await {
        tracing::warn!("the database from before the upgrade is not kept: {error:#}");
    }
}

/// Build the supervisor and the app state, and put this process's outbound
/// calls under its network policy.
pub fn build(parts: Parts) -> (SharedState, Arc<Supervisor>) {
    let (state, supervisor) = assembled(parts);
    let installed = state.network.install();
    let _ = installed.inspect_err(|e| tracing::error!("the network policy could not be installed: {e:#}"));
    (state, supervisor)
}

fn assembled(parts: Parts) -> (SharedState, Arc<Supervisor>) {
    let supervisor = Supervisor::new(supervisor_config(&parts.config, host_token()));
    let wiring = wiring(&supervisor, &parts);
    let embedder = Point::new("embedder", wiring.contributions.clone());
    let state = AppState::new(
        parts.config,
        parts.ffprobe,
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
    use std::time::Duration;

    use kroma_testing::TempDir;

    use super::*;
    use crate::boot::transcriber::TranscriberClient;

    fn first_boot() -> (TempDir, SharedState, Arc<Supervisor>) {
        let dir = kroma_testing::temp_dir("boot-state");
        let config = Config {
            data_dir: dir.path().to_path_buf(),
            ..Config::default()
        };
        let db = kroma_db::testing::empty_at(&config.db_path());
        let settings = Settings::load(&db);
        let (state, supervisor) = assembled(Parts {
            config,
            ffprobe: Ffprobe::absent(),
            db,
            settings,
        });
        (dir, state, supervisor)
    }

    #[tokio::test]
    async fn a_server_that_upgraded_its_database_keeps_the_one_before() {
        let dir = kroma_testing::temp_dir("boot-upgraded");
        let config = Config {
            data_dir: dir.path().to_path_buf(),
            ..Config::default()
        };
        let path = config.db_path();
        let version = kroma_db::testing::left_by_an_earlier_release(&path);
        let kept = path.with_added_extension(format!("pre-v{version}"));

        let parts = Parts::open(config, &FirstPass::read()).unwrap();
        let named = async {
            while !kept.is_file() {
                tokio::time::sleep(Duration::from_millis(10)).await;
            }
        };
        tokio::time::timeout(Duration::from_secs(20), named)
            .await
            .unwrap();

        assert_eq!(
            kroma_db::version_held(&parts.db).unwrap(),
            kroma_db::schema_version()
        );
    }

    #[tokio::test]
    async fn a_copy_that_cannot_be_kept_is_said_in_the_log_and_stops_nothing() {
        let dir = kroma_testing::temp_dir("boot-upgraded-refused");
        let path = dir.path().join("kroma.db");
        kroma_db::testing::left_by_an_earlier_release(&path);
        let (pool, copy) = kroma_db::init_at_once(&path).unwrap();
        std::fs::remove_file(dir.path().join("kroma.db.copying")).unwrap();

        keep_after(FirstPass::read(), copy.unwrap()).await;

        assert_eq!(
            kroma_db::version_held(&pool).unwrap(),
            kroma_db::schema_version()
        );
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
