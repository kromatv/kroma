use kroma_engine::state::SharedState;
use kroma_module_supervisor::Supervisor;

/// The enabled modules that hard-depend on `id`, which removing it would break
/// at their next call to it.
pub fn enabled_dependents(state: &SharedState, id: &str) -> Vec<String> {
    kroma_module_supervisor::installed::manifests(state)
        .into_iter()
        .filter(|m| m.id != id && m.dependencies.iter().any(|d| d.id == id))
        .filter(|m| kroma_engine::modules::module_enabled(&state.settings, &m.id))
        .map(|m| m.id)
        .collect()
}

/// Removes an installed module, then the jobs it owned and its saved settings.
pub fn remove_module(sup: &Supervisor, state: &SharedState, id: &str) -> anyhow::Result<()> {
    sup.uninstall(id)?;
    state.jobs.forget_owner(id);
    kroma_engine::modules::forget_config(&state.settings, &state.db, id)
}
