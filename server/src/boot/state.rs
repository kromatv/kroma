//! Assembling the running state: the module supervisor, the one hook the core
//! uses to reach a module, and the `AppState` everything else hangs off.

use std::sync::Arc;

use kroma_config::Config;
use kroma_db as db;
use kroma_engine::point::Point;
use kroma_engine::services::home_rows::{self, HomeRows};
use kroma_engine::services::importers::{self, Importers};
use kroma_engine::services::notify::types::DeclaredTypes;
use kroma_engine::services::settings::Settings;
use kroma_engine::services::together::{self, Together};
use kroma_engine::{infra, state};
use kroma_module_supervisor::{Supervisor, SupervisorConfig};

use crate::boot::transcriber::TranscriberClient;

/// Build the supervisor and the app state. The state is handed a FUNCTION for
/// reaching modules, never the supervisor and never a module id: which module
/// answers a contract is resolved fresh on every call.
pub fn build(
    config: Config,
    ffprobe_available: bool,
    db: db::Pool,
    settings: Settings,
) -> (state::SharedState, Arc<Supervisor>) {
    // Authenticates the callbacks a module makes back into the core.
    let host_token: String = {
        use rand::RngExt;
        rand::rng()
            .sample_iter(rand::distr::Alphanumeric)
            .take(32)
            .map(char::from)
            .collect()
    };
    let supervisor = Supervisor::new(supervisor_config(&config, host_token));

    let mut services: std::collections::HashMap<
        std::any::TypeId,
        Arc<dyn std::any::Any + Send + Sync>,
    > = std::collections::HashMap::new();
    services.insert(
        std::any::TypeId::of::<Supervisor>(),
        supervisor.clone() as Arc<dyn std::any::Any + Send + Sync>,
    );
    services.insert(
        std::any::TypeId::of::<DeclaredTypes>(),
        Arc::new(declared_types(&supervisor)),
    );

    // The first of the two things the core knows about modules: how to reach
    // whoever contributes a named point. Which module that is, or whether one is
    // installed at all, it never learns.
    let contributions: state::Contributions = {
        let supervisor = supervisor.clone();
        Arc::new(move |point: &str| supervisor.contributions(point))
    };

    // And the second: which installed modules came from the official catalog, so
    // the statistics can name them without a third-party id ever leaving the box.
    // Still a function, still no roster.
    let official_modules: state::OfficialModules = {
        let supervisor = supervisor.clone();
        Arc::new(move || {
            supervisor
                .installed_ids()
                .into_iter()
                .filter(|id| supervisor.origin(id).official)
                .collect()
        })
    };

    let permissions: kroma_engine::services::network::DeclaredPermissions = {
        let supervisor = supervisor.clone();
        Arc::new(move |id: &str| supervisor.permissions_of(id))
    };

    let network_providers: kroma_engine::services::network::NetworkProviders = {
        let supervisor = supervisor.clone();
        let settings = settings.clone();
        Arc::new(move || {
            supervisor
                .installed_manifests()
                .into_iter()
                .filter(|m| m.contributes.iter().any(|c| c.point == "network"))
                .filter(|m| kroma_engine::modules::module_enabled(&settings, &m.id))
                .map(|m| m.id)
                .collect()
        })
    };

    let network_listeners = {
        let settings = settings.clone();
        supervisor.listeners_of(move |id| kroma_engine::modules::module_enabled(&settings, id))
    };

    // Transcription is long-running and rides a DB row for progress, so the core
    // holds a client for it. The embedder needs none: the state builds that point
    // from the same resolver.
    let transcriber = Arc::new(TranscriberClient::new(
        point(&contributions, "transcriber"),
        db.clone(),
    ));
    services.insert(std::any::TypeId::of::<TranscriberClient>(), transcriber);
    services.insert(
        std::any::TypeId::of::<kroma_engine::services::trailers::Trailers>(),
        Arc::new(kroma_engine::services::trailers::Trailers::in_data_dir(&config.data_dir)),
    );
    services.extend(point_services(&supervisor, &contributions));

    // Empty job roster: modules register their own jobs over `/_host/register-job`.
    let state = state::AppState::new(
        config,
        ffprobe_available,
        db,
        settings,
        kroma_engine::point::Point::new("embedder", contributions.clone()),
        kroma_engine::state::ModuleWiring {
            services,
            jobs: &[],
            contributions,
            official_modules,
            permissions,
            network_providers,
            network_listeners,
        },
    );
    if let Err(e) = state.network.install() {
        tracing::error!("the network policy could not be installed: {e:#}");
    }
    (state, supervisor)
}

/// The notification types installed modules declare, read off the supervisor's
/// listing on every ask so an install or an upgrade is picked up unwired.
pub(crate) fn declared_types(supervisor: &Arc<Supervisor>) -> DeclaredTypes {
    let supervisor = supervisor.clone();
    DeclaredTypes::new(move || supervisor.notification_types())
}

type Service = (std::any::TypeId, Arc<dyn std::any::Any + Send + Sync>);

fn point_services(supervisor: &Arc<Supervisor>, contributions: &state::Contributions) -> [Service; 3] {
    let answering = |name| Point::new(name, contributions.clone());
    let [imports, rows] =
        services_answering(supervisor, answering(importers::POINT), answering(home_rows::POINT));
    [imports, rows, together_answering(answering(together::POINT))]
}

/// The services the core asks a point through: an import from another server,
/// answered by `importers`, and a viewer's home rows, answered by `rows` in the
/// words of the catalogs each module's bundle ships.
pub(crate) fn services_answering(
    supervisor: &Arc<Supervisor>,
    importers: Point,
    rows: Point,
) -> [Service; 2] {
    let supervisor = supervisor.clone();
    let catalogs = Arc::new(move |id: &str| supervisor.catalogs_of(id));
    [
        (std::any::TypeId::of::<Importers>(), Arc::new(Importers::new(importers))),
        (std::any::TypeId::of::<HomeRows>(), Arc::new(HomeRows::new(rows, catalogs))),
    ]
}

/// Watching together, answered by `rooms`.
pub(crate) fn together_answering(rooms: Point) -> Service {
    (std::any::TypeId::of::<Together>(), Arc::new(Together::new(rooms)))
}

/// Whether `settings` leave a module turned on, asked afresh on every call.
pub(crate) fn enabled_in(settings: &Settings) -> kroma_module_supervisor::Enabled {
    let settings = settings.clone();
    Arc::new(move |id: &str| kroma_engine::modules::module_enabled(&settings, id))
}

/// A resolver for one point name. It re-asks on every call, so a module installed
/// or restarted later is picked up with nothing re-wired.
fn point(resolve: &state::Contributions, name: &'static str) -> kroma_module_host::Resolver {
    let resolve = resolve.clone();
    Arc::new(move || {
        let found = resolve(name).into_iter().next()?;
        Some((found.base_url, found.token))
    })
}

pub(crate) fn supervisor_config(config: &Config, host_token: String) -> SupervisorConfig {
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
            infra::logbuf::LOG_BUFFER.push_module_line(id, line);
        })),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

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

    #[tokio::test]
    async fn a_module_is_turned_on_until_its_setting_turns_it_off() {
        let t = crate::api::test_support::test_app();
        let enabled = enabled_in(&t.state.settings);
        let before = enabled("tv.kroma.state-off");

        kroma_engine::modules::set_module_enabled(
            &t.state.settings,
            &t.state.db,
            "tv.kroma.state-off",
            false,
        );

        assert!(before);
        assert!(!enabled("tv.kroma.state-off"));
        assert!(enabled("tv.kroma.state-on"));
    }

    #[test]
    fn the_importers_the_home_rows_and_the_rooms_are_asked_through_their_points() {
        let supervisor = Supervisor::new(supervisor_config(&Config::default(), "token".into()));
        let nobody: state::Contributions = Arc::new(|_| Vec::new());

        let services = point_services(&supervisor, &nobody);

        let ids: Vec<_> = services.iter().map(|(id, _)| *id).collect();
        assert_eq!(
            ids,
            [
                std::any::TypeId::of::<Importers>(),
                std::any::TypeId::of::<HomeRows>(),
                std::any::TypeId::of::<Together>(),
            ]
        );
    }

    #[test]
    fn a_module_s_output_reaches_the_log_viewer_under_its_id() {
        let supervisor = supervisor_config(&Config::default(), "token".into());

        (supervisor.log_line.expect("a log sink"))("tv.kroma.state-test", "hello");

        assert!(infra::logbuf::LOG_BUFFER
            .sources()
            .iter()
            .any(|source| source.contains("tv.kroma.state-test")));
    }
}
