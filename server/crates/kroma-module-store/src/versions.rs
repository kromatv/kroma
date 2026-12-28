//! The versions of a module an operator can go to, and what this server makes
//! of each.

use kroma_engine::state::SharedState;
use kroma_module_manifest::ModuleManifest;
use kroma_module_supervisor::{Age, Origin, Supervisor};
use serde_json::{json, Value};

use super::catalog::{compat_verdict, pick_artifact, CatalogModule, Registries};
use super::refusal::Refusal;
use super::registries;
use super::signature::{keeps_pin, SignatureProblem};
use super::update::stranded_by;

/// `GET /store/{id}/versions`: every version of `id` its registry still serves,
/// newest first, with why this server refuses the ones it does.
pub async fn versions_view(
    state: &SharedState,
    sup: &Supervisor,
    id: &str,
) -> anyhow::Result<Value> {
    let versions = registries::versions(state, Registries::new(sup, Age::Kept), id).await?;
    let here = Here::of(state, sup, id);
    let rows: Vec<Value> = versions.iter().map(|m| here.row(m)).collect();
    Ok(json!({ "id": id, "versions": rows }))
}

/// What is installed already, which a version of one module has to fit.
pub(super) struct Here<'a> {
    state: &'a SharedState,
    installed: Vec<ModuleManifest>,
    origin: Origin,
}

impl<'a> Here<'a> {
    pub(super) fn of(state: &'a SharedState, sup: &Supervisor, id: &str) -> Self {
        Self {
            state,
            installed: kroma_module_supervisor::installed::manifests(state),
            origin: sup.origin(id),
        }
    }

    /// Why `m`, a version this server runs, still cannot take the place of the
    /// installed one: another key signed that one, or a module needs it.
    pub(super) fn refuses(&self, m: &CatalogModule) -> Option<Refusal> {
        if !keeps_pin(m, self.origin.signer.as_deref()) {
            return Some(Refusal::Signature {
                problem: SignatureProblem::OtherThanInstalled,
            });
        }
        let enabled =
            |id: &str| kroma_engine::modules::module_enabled(&self.state.settings, id);
        let needing = stranded_by(&self.installed, &enabled, m);
        (!needing.is_empty()).then(|| Refusal::Needed {
            by: needing.into_iter().map(|m| m.name.clone()).collect(),
        })
    }

    fn row(&self, m: &CatalogModule) -> Value {
        let refusal = compat_verdict(m).err().or_else(|| self.refuses(m));
        json!({
            "version": m.version,
            "releasedAt": m.released_at,
            "size": pick_artifact(m).and_then(|artifact| artifact.size),
            "compatible": refusal.is_none(),
            "reason": refusal.as_ref().map(Refusal::reason),
            "refusal": refusal,
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::catalog;
    use crate::test_support::test_app;

    #[test]
    fn a_version_another_key_signed_does_not_replace_the_installed_one() {
        let t = test_app();
        let here = Here {
            state: &t.state,
            installed: Vec::new(),
            origin: Origin {
                signer: Some("ed25519-key".into()),
                ..Origin::default()
            },
        };

        let refused = here.refuses(&catalog::test_module("com.acme.notes", "2.0.0"));

        let problem = SignatureProblem::OtherThanInstalled;
        assert_eq!(refused, Some(Refusal::Signature { problem }));
    }
}
