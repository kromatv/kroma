//! The two tokens a module holds: the one it calls the core back with, which
//! names it, and the one its own routes accept.

use std::collections::HashMap;
use std::sync::RwLock;

use kroma_module_host::host_token::ct_eq;
use kroma_module_manifest::ModuleManifest;

use super::Supervisor;

const PORT_PREFIX: &str = "_port/";

fn minted(tokens: &RwLock<HashMap<String, String>>, id: &str) -> String {
    if let Some(token) = tokens.read().unwrap().get(id) {
        return token.clone();
    }
    tokens
        .write()
        .unwrap()
        .entry(id.to_string())
        .or_insert_with(kroma_primitives::random_token)
        .clone()
}

fn minted_for(tokens: &RwLock<HashMap<String, String>>, module_id: &str, bearer: &str) -> bool {
    tokens
        .read()
        .unwrap()
        .get(module_id)
        .is_some_and(|token| ct_eq(token.as_bytes(), bearer.as_bytes()))
}

impl Supervisor {
    /// The token `id` calls back with: minted on first ask, stable for the life
    /// of this server, and naming its holder.
    pub fn module_token(&self, id: &str) -> String {
        minted(&self.module_tokens, id)
    }

    /// The module `token` was minted for, or `None` for the fabric token and for
    /// anything else.
    pub fn module_of_token(&self, token: &str) -> Option<String> {
        self.module_tokens
            .read()
            .unwrap()
            .iter()
            .find(|(_, token_minted)| ct_eq(token_minted.as_bytes(), token.as_bytes()))
            .map(|(id, _)| id.clone())
    }

    /// The token `id`'s own routes accept, handed to it as `KROMA_HOST_TOKEN`.
    /// No other module holds it: [`Self::peer_bearer`] puts it on a call to a
    /// point the caller declared.
    pub fn port_token(&self, id: &str) -> String {
        minted(&self.port_tokens, id)
    }

    /// Whether the bearer in `headers` may register `module_id`'s jobs or event
    /// subscriptions: the fabric token, or either token minted for that module.
    pub fn request_speaks_for(&self, module_id: &str, headers: &axum::http::HeaderMap) -> bool {
        headers
            .get(axum::http::header::AUTHORIZATION)
            .and_then(|v| v.to_str().ok())
            .and_then(|v| v.strip_prefix("Bearer "))
            .is_some_and(|bearer| self.speaks_for(module_id, bearer))
    }

    fn speaks_for(&self, module_id: &str, bearer: &str) -> bool {
        ct_eq(self.cfg.host_token.as_bytes(), bearer.as_bytes())
            || minted_for(&self.module_tokens, module_id, bearer)
            || minted_for(&self.port_tokens, module_id, bearer)
    }

    /// The answers to `point` that `caller` may reach: none unless its manifest
    /// consumes or defines the point. A refused ask is said on the caller's log.
    pub fn contributions_for(
        &self,
        caller: &str,
        point: &str,
    ) -> Vec<kroma_module_host::Contribution> {
        if !declares(&self.installed_manifests(), caller, point) {
            self.say(
                caller,
                &format!("WARN asked for {point}, which its manifest neither consumes nor defines; not resolved"),
            );
            return Vec::new();
        }
        self.answers(point, true)
    }

    /// The bearer a call from the holder of `bearer` to `peer` at `tail` goes on
    /// with: `peer`'s port token, when `bearer` names a module whose manifest
    /// consumes or defines a point `peer` answers and `tail` is
    /// `_port/<that point>/<method>`. `None` for any other call, which is said on
    /// the caller's log.
    pub fn peer_bearer(&self, bearer: &str, peer: &str, tail: &str) -> Option<String> {
        let caller = self.module_of_token(bearer)?;
        let installed = self.installed_manifests();
        let reached = is_plain_tail(tail)
            && installed
                .iter()
                .filter(|m| m.id == peer)
                .flat_map(|m| &m.contributes)
                .any(|answer| {
                    is_method_of(tail, &answer.point)
                        && declares(&installed, &caller, &answer.point)
                });
        if !reached {
            self.say(
                &caller,
                &format!("WARN called {peer} at /{tail}, which is no point its manifest consumes or defines; refused"),
            );
            return None;
        }
        Some(self.port_token(peer))
    }
}

fn declares(installed: &[ModuleManifest], caller: &str, point: &str) -> bool {
    installed.iter().any(|m| {
        m.id == caller
            && (m.consumes.iter().any(|need| need.point == point)
                || m.defines_points
                    .iter()
                    .any(|def| format!("{caller}/{}", def.name) == point))
    })
}

fn is_method_of(tail: &str, point: &str) -> bool {
    tail.strip_prefix(PORT_PREFIX)
        .and_then(|rest| rest.strip_prefix(point))
        .and_then(|rest| rest.strip_prefix('/'))
        .is_some_and(|method| !method.is_empty())
}

fn is_plain_tail(tail: &str) -> bool {
    tail.bytes()
        .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'-' | b'_' | b'.' | b'~' | b'/'))
        && tail
            .split('/')
            .all(|segment| !matches!(segment, "" | "." | ".."))
}

#[cfg(test)]
mod tests {
    use std::sync::{Arc, Mutex};

    use super::*;
    use crate::SupervisorConfig;

    fn supervisor(dir: &std::path::Path, said: Arc<Mutex<Vec<String>>>) -> Arc<Supervisor> {
        Supervisor::new(SupervisorConfig {
            modules_dir: dir.to_path_buf(),
            core_port: 0,
            host_token: "fabric".into(),
            db_path: dir.join("db.sqlite"),
            data_dir: dir.to_path_buf(),
            reserved_ids: Vec::new(),
            server_version: "0.1.4".into(),
            core_schema: Default::default(),
            log_line: Some(Arc::new(move |id: &str, line: &str| {
                said.lock().unwrap().push(format!("{id}: {line}"));
            })),
        })
    }

    #[test]
    fn a_module_speaks_for_itself_and_for_no_other_module() {
        let dir = kroma_testing::temp_dir("speaks-for");
        let sup = supervisor(dir.path(), Arc::default());
        let own_port = sup.port_token("com.example.one");
        let own_callback = sup.module_token("com.example.one");
        let other_port = sup.port_token("com.example.two");

        assert!(sup.speaks_for("com.example.one", &own_port));
        assert!(sup.speaks_for("com.example.one", &own_callback));
        assert!(sup.speaks_for("com.example.one", "fabric"));
        assert!(!sup.speaks_for("com.example.one", &other_port));
        assert!(!sup.speaks_for("com.example.three", &own_port));
        assert!(!sup.speaks_for("com.example.one", ""));
    }

    #[test]
    fn a_port_token_is_no_callback_identity() {
        let dir = kroma_testing::temp_dir("port-token");
        let sup = supervisor(dir.path(), Arc::default());

        let port = sup.port_token("com.example.one");

        assert_eq!(sup.port_token("com.example.one"), port, "stable per module");
        assert_ne!(port, sup.module_token("com.example.one"));
        assert_ne!(port, "fabric");
        assert_eq!(sup.module_of_token(&port), None);
    }

    #[test]
    fn a_point_the_caller_never_declared_resolves_to_nothing_and_says_so() {
        let dir = kroma_testing::temp_dir("undeclared-point");
        let said = Arc::new(Mutex::new(Vec::new()));
        let sup = supervisor(dir.path(), said.clone());
        let module = dir.path().join("com.example.nosy");
        std::fs::create_dir_all(&module).unwrap();
        std::fs::write(
            module.join("module.json"),
            format!(
                r#"{{"schemaVersion":{},"id":"com.example.nosy","name":"Nosy","version":"1.0.0"}}"#,
                kroma_module_manifest::MODULE_SCHEMA_VERSION
            ),
        )
        .unwrap();

        let found = sup.contributions_for("com.example.nosy", "tv.kroma.indexer/db");

        assert!(found.is_empty());
        let said = said.lock().unwrap();
        assert!(
            said.iter().any(
                |line| line.starts_with("com.example.nosy: WARN asked for tv.kroma.indexer/db")
            ),
            "{said:?}"
        );
    }
}
