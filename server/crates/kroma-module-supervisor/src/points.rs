//! The points modules answer: who answers one, and which module may reach it.

use kroma_module_host::Contribution;
use kroma_module_manifest::{self as manifest, ModuleManifest};

use crate::{Endpoint, Supervisor};

impl Supervisor {
    /// Every running module that contributes `point`, found by reading the
    /// installed manifests, as the core reaches it. Resolved per call, so a
    /// contributor that was just installed or restarted is picked up with
    /// nothing re-wired, and no caller anywhere names a module id.
    ///
    /// A manifest that declares the point but whose module is not running is
    /// passed over rather than answered with, so a second contributor still
    /// answers.
    ///
    /// A contribution built against a different MAJOR than the definer serves is
    /// skipped, and said so on that module's own log, rather than resolved to and
    /// failing a request an hour later. The definer is found from the point's own
    /// name, which is why a point carries one.
    pub fn contributions(&self, point: &str) -> Vec<Contribution> {
        self.answers(point, |module, live| {
            (live.url(""), self.port_token(module))
        })
    }

    /// The answers to `point` that `caller` may reach: none unless its manifest
    /// consumes or defines the point. A refused ask is said on the caller's log.
    pub fn contributions_for(&self, caller: &str, point: &str) -> Vec<Contribution> {
        if !declares(&self.installed_manifests(), caller, point) {
            self.say(
                caller,
                &format!("WARN asked for {point}, which its manifest neither consumes nor defines; not resolved"),
            );
            return Vec::new();
        }
        let core = kroma_http::loopback::unix_url(&self.host_socket());
        self.answers(point, |module, _| {
            (format!("{core}/api/module/{module}"), String::new())
        })
    }

    // `reached` names where a module answers and the token it takes there.
    fn answers(
        &self,
        point: &str,
        reached: impl Fn(&str, &Endpoint) -> (String, String),
    ) -> Vec<Contribution> {
        let installed = self.installed_manifests();
        let defined_at = point_major(&installed, point);
        let mut out = Vec::new();
        for module in &installed {
            let Some(live) = self.endpoint_of(&module.id) else {
                continue;
            };
            let answers = module
                .contributes
                .iter()
                .filter(|answer| answer.point == point);
            for answer in answers.filter(|answer| self.serves(&module.id, answer, defined_at)) {
                let (base_url, token) = reached(&module.id, &live);
                out.push(Contribution {
                    module_id: module.id.clone(),
                    instance: answer.id.clone(),
                    base_url,
                    token,
                });
            }
        }
        out
    }

    fn serves(
        &self,
        module: &str,
        answer: &manifest::Contribution,
        defined_at: Option<u32>,
    ) -> bool {
        let Some(major) = defined_at.filter(|major| *major != answer.version) else {
            return true;
        };
        self.say(
            module,
            &format!(
                "ERROR answers {} at v{} but it is defined at v{major}; not resolved",
                answer.point, answer.version
            ),
        );
        false
    }
}

pub(crate) fn declares(installed: &[ModuleManifest], caller: &str, point: &str) -> bool {
    installed.iter().any(|m| {
        m.id == caller
            && (m.consumes.iter().any(|need| need.point == point)
                || m.defines_points
                    .iter()
                    .any(|def| format!("{caller}/{}", def.name) == point))
    })
}

// `None` when no installed manifest defines the point, as for a bare name, one of
// the handful the core calls: an answer's version is then taken as given.
fn point_major(installed: &[ModuleManifest], point: &str) -> Option<u32> {
    let (definer, local) = point.split_once('/')?;
    installed
        .iter()
        .find(|m| m.id == definer)?
        .defines_points
        .iter()
        .find(|d| d.name == local)
        .map(|d| d.version)
}

#[cfg(test)]
mod tests {
    use axum::Router;

    use crate::test_support::{install, supervisor};

    const ANSWERS: &str = r#""contributes": [{ "point": "com.example.indexer/db", "id": "main" }]"#;

    #[tokio::test]
    async fn an_answer_built_against_another_major_of_the_point_is_passed_over() {
        let dir = kroma_testing::temp_dir("points-major");
        let sup = supervisor(dir.path());
        install(dir.path(), "com.example.engine", ANSWERS);
        sup.stand_in("com.example.engine", Router::new());

        let answered = [1, 2].map(|major| {
            let defines = format!(r#""definesPoints": [{{ "name": "other", "version": 9 }}, {{ "name": "db", "version": {major} }}]"#);
            install(dir.path(), "com.example.indexer", &defines);
            sup.invalidate_manifests();
            sup.contributions("com.example.indexer/db").len()
        });

        assert_eq!(answered, [1, 0]);
    }
}
