//! How the core reaches the modules: functions that ask the supervisor afresh
//! on every call, so one installed or restarted later is picked up with nothing
//! re-wired. Which module answers a contract, or whether one is installed at
//! all, the core never learns.

use std::any::{Any, TypeId};
use std::collections::HashMap;
use std::sync::Arc;

use kroma_engine::modules::module_enabled;
use kroma_engine::point::Point;
use kroma_engine::services::home_rows::{self, HomeRows};
use kroma_engine::services::importers::{self, Importers};
use kroma_engine::services::network::{DeclaredPermissions, NetworkProviders};
use kroma_engine::services::notify::types::DeclaredTypes;
use kroma_engine::services::on_screen::faces::{self, Faces};
use kroma_engine::services::settings::Settings;
use kroma_engine::services::trailers::Trailers;
use kroma_engine::state::{Contributions, ModuleWiring, OfficialModules};
use kroma_module_host::Resolver;
use kroma_module_supervisor::{Enabled, Supervisor};

use super::state::Parts;
use super::transcriber::TranscriberClient;

type Service = (TypeId, Arc<dyn Any + Send + Sync>);

const NETWORK: &str = "network";
const TRANSCRIBER: &str = "transcriber";

/// Everything the state reaches a module through. The job roster is empty:
/// modules register their own over `/_host/register-job`.
pub(crate) fn wiring(supervisor: &Arc<Supervisor>, parts: &Parts) -> ModuleWiring {
    let contributions = contributions(supervisor);
    let mut services = HashMap::from(core_services(supervisor, parts, &contributions));
    services.extend(point_services(supervisor, &contributions));
    ModuleWiring {
        services,
        jobs: &[],
        contributions,
        official_modules: official_modules(supervisor),
        permissions: permissions(supervisor),
        network_providers: network_providers(supervisor, enabled_in(&parts.settings)),
        network_listeners: {
            let enabled = enabled_in(&parts.settings);
            supervisor.listeners_of(move |id| enabled(id))
        },
    }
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
        held(Importers::new(importers)),
        held(HomeRows::new(rows, catalogs)),
    ]
}

/// Whether `settings` leave a module turned on, asked afresh on every call.
pub(crate) fn enabled_in(settings: &Settings) -> Enabled {
    let settings = settings.clone();
    Arc::new(move |id: &str| module_enabled(&settings, id))
}

fn held<T: Any + Send + Sync>(service: T) -> Service {
    (TypeId::of::<T>(), Arc::new(service))
}

fn core_services(
    supervisor: &Arc<Supervisor>,
    parts: &Parts,
    contributions: &Contributions,
) -> [Service; 4] {
    let transcriber = answering(contributions, TRANSCRIBER);
    [
        (TypeId::of::<Supervisor>(), supervisor.clone()),
        held(declared_types(supervisor)),
        held(TranscriberClient::new(transcriber, parts.db.clone())),
        held(Trailers::in_data_dir(&parts.config.data_dir)),
    ]
}

fn point_services(supervisor: &Arc<Supervisor>, contributions: &Contributions) -> [Service; 3] {
    let point = |name| Point::new(name, contributions.clone());
    let [importers, rows] =
        services_answering(supervisor, point(importers::POINT), point(home_rows::POINT));
    [importers, rows, held(Faces::new(point(faces::POINT)))]
}

fn declared_types(supervisor: &Arc<Supervisor>) -> DeclaredTypes {
    let supervisor = supervisor.clone();
    DeclaredTypes::new(move || supervisor.notification_types())
}

fn contributions(supervisor: &Arc<Supervisor>) -> Contributions {
    let supervisor = supervisor.clone();
    Arc::new(move |point: &str| supervisor.contributions(point))
}

fn answering(contributions: &Contributions, point: &'static str) -> Resolver {
    let contributions = contributions.clone();
    Arc::new(move || {
        let found = contributions(point).into_iter().next()?;
        Some((found.base_url, found.token))
    })
}

fn official_modules(supervisor: &Arc<Supervisor>) -> OfficialModules {
    let supervisor = supervisor.clone();
    Arc::new(move || {
        let mut installed = supervisor.installed_ids();
        installed.retain(|id| supervisor.origin(id).official);
        installed
    })
}

fn permissions(supervisor: &Arc<Supervisor>) -> DeclaredPermissions {
    let supervisor = supervisor.clone();
    Arc::new(move |id: &str| supervisor.permissions_of(id))
}

fn network_providers(supervisor: &Arc<Supervisor>, enabled: Enabled) -> NetworkProviders {
    let supervisor = supervisor.clone();
    Arc::new(move || {
        let installed = supervisor.installed_manifests().into_iter();
        installed
            .filter(|module| module.contributes.iter().any(|c| c.point == NETWORK))
            .filter(|module| enabled(&module.id))
            .map(|module| module.id)
            .collect()
    })
}

#[cfg(test)]
mod tests;
