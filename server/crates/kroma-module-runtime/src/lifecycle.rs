use kroma_module_host::ServerModule;
use kroma_module_wire::{Api, Lifecycle};

use crate::events::wanted_topics;
use crate::jobs::job_specs;
use crate::migrations::declared_migrations;
use crate::remote_host::RemoteHost;

pub(crate) fn declared(modules: &[Box<dyn ServerModule<RemoteHost>>]) -> anyhow::Result<Lifecycle> {
    Ok(Lifecycle {
        migrations: declared_migrations(modules)?,
        jobs: job_specs(modules),
        events: wanted_topics(modules),
        reads: modules
            .iter()
            .flat_map(|module| module.reads())
            .map(|path| (*path).to_string())
            .collect(),
        api: modules.iter().filter_map(|module| module.api()).reduce(Api::merge),
    })
}
