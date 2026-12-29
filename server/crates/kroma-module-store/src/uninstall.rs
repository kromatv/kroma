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

#[cfg(test)]
mod tests {
    use super::enabled_dependents;
    use crate::test_support::{installed_module, test_app};

    #[tokio::test]
    async fn a_module_is_held_by_the_others_that_need_it_and_never_by_itself() {
        let t = test_app();
        let needs = |id: &str| format!(r#", "dependencies": {{ "{id}": "*" }}"#);
        installed_module(&t, "tv.x.lib", &needs("tv.x.lib"));
        installed_module(&t, "tv.x.app", &needs("tv.x.lib"));
        installed_module(&t, "tv.x.other", &needs("tv.x.app"));

        let held_by = |id| enabled_dependents(&t.state, id);

        assert_eq!(held_by("tv.x.lib"), ["tv.x.app"]);
        assert_eq!(held_by("tv.x.app"), ["tv.x.other"]);
        assert!(held_by("tv.x.other").is_empty());
    }
}
