use std::path::Path;
use std::sync::{Arc, Mutex};

use kroma_module_supervisor::{INSTALLED_DIR, Supervisor, SupervisorConfig};

const ENGINE: &str = "com.example.engine";
const CONSUMER: &str = "com.example.consumer";
const INDEXER: &str = "com.example.indexer";
const STRANGER: &str = "com.example.stranger";

struct Peers {
    supervisor: Arc<Supervisor>,
    said: Arc<Mutex<Vec<String>>>,
    _dir: tempfile::TempDir,
}

fn install(dir: &Path, id: &str, points: &str) {
    let module = dir.join(INSTALLED_DIR).join(id);
    std::fs::create_dir_all(&module).unwrap();
    std::fs::write(
        module.join("module.json"),
        format!(
            r#"{{ "schemaVersion": {}, "id": "{id}", "name": "{id}", "version": "1.0.0"{points} }}"#,
            kroma_module_manifest::MODULE_SCHEMA_VERSION
        ),
    )
    .unwrap();
}

fn peers(tag: &str) -> Peers {
    let dir = kroma_testing::temp_dir(tag);
    install(
        dir.path(),
        ENGINE,
        r#", "contributes": [{ "point": "com.example.engine/run" }, { "point": "com.example.indexer/db" }]"#,
    );
    install(dir.path(), CONSUMER, r#", "consumes": [{ "point": "com.example.engine/run" }]"#);
    install(dir.path(), INDEXER, r#", "definesPoints": [{ "name": "db" }]"#);
    install(dir.path(), STRANGER, "");
    let said: Arc<Mutex<Vec<String>>> = Arc::default();
    let log = said.clone();
    let supervisor = Supervisor::new(SupervisorConfig {
        modules_dir: dir.path().to_path_buf(),
        core_port: 0,
        host_token: "fabric".into(),
        db_path: dir.path().join("kroma.db"),
        data_dir: dir.path().to_path_buf(),
        reserved_ids: Vec::new(),
        server_version: "0.0.0-test".into(),
        core_schema: Default::default(),
        log_line: Some(Arc::new(move |id: &str, line: &str| {
            log.lock().unwrap().push(format!("{id}: {line}"));
        })),
    });
    Peers {
        supervisor,
        said,
        _dir: dir,
    }
}

impl Peers {
    fn call(&self, caller: &str, tail: &str) -> Option<String> {
        let bearer = self.supervisor.module_token(caller);
        self.supervisor.peer_bearer(&bearer, ENGINE, tail)
    }
}

#[test]
fn a_module_reaches_a_peer_at_a_method_of_a_point_it_consumes() {
    let peers = peers("peer-consumes");

    let bearer = peers.call(CONSUMER, "_port/com.example.engine/run/start");

    assert_eq!(bearer, Some(peers.supervisor.port_token(ENGINE)));
}

#[test]
fn the_module_that_defines_a_point_reaches_the_peer_that_answers_it() {
    let peers = peers("peer-defines");

    let bearer = peers.call(INDEXER, "_port/com.example.indexer/db/query");

    assert_eq!(bearer, Some(peers.supervisor.port_token(ENGINE)));
}

#[test]
fn a_call_to_a_point_the_caller_never_declared_is_refused_and_said() {
    let peers = peers("peer-undeclared");

    let bearer = peers.call(STRANGER, "_port/com.example.engine/run/start");

    assert_eq!(bearer, None);
    let said = peers.said.lock().unwrap();
    assert!(
        said.iter()
            .any(|line| line.starts_with("com.example.stranger: WARN called com.example.engine")),
        "{said:?}"
    );
}

#[test]
fn a_tail_that_is_no_plain_method_of_the_point_is_refused() {
    let peers = peers("peer-tails");

    let refused = [
        "_port/com.example.engine/run/",
        "_port/com.example.engine/run/../../admin",
        "_port/com.example.engine/run//start",
        "_port/com.example.engine/run/st%61rt",
        "_port/com.example.engine/running",
        "api/com.example.engine/run/start",
    ]
    .map(|tail| peers.call(CONSUMER, tail));

    assert_eq!(refused, [None, None, None, None, None, None]);
}

#[test]
fn a_bearer_that_names_no_module_reaches_no_peer() {
    let peers = peers("peer-bearer");
    let port = peers.supervisor.port_token(CONSUMER);

    let tail = "_port/com.example.engine/run/start";

    assert_eq!(peers.supervisor.peer_bearer(&port, ENGINE, tail), None);
    assert_eq!(peers.supervisor.peer_bearer("fabric", ENGINE, tail), None);
}
