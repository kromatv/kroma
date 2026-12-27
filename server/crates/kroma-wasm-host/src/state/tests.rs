use super::*;
use std::sync::Mutex;

use crate::bindings::kroma::module::{
    files::Host as _, host_api::Host as _, lan::Host as _, net::Host as _, process::Host as _,
    sql::Host as _,
};
use crate::Limits;

struct FetchesOnly;

impl NetPolicy for FetchesOnly {
    fn fetch(&self, request: &net::FetchRequest) -> Result<Response, String> {
        Err(format!("{} is not declared", request.purpose))
    }
}

fn state() -> State {
    let grant = Grant {
        policy: Arc::new(FetchesOnly),
        settings: Settings::default(),
        limits: Limits {
            memory_bytes: 1024,
            cpu_budget: Duration::ZERO,
        },
        env: Vec::new(),
        log: None,
        preopens: Vec::new(),
        databases: None,
        processes: None,
        lan: None,
        files: None,
        media: None,
        sockets: None,
    };
    State::new(grant, &[]).unwrap()
}

fn asking(purpose: &str) -> net::FetchRequest {
    net::FetchRequest {
        purpose: purpose.to_string(),
        method: "GET".to_string(),
        url: "https://example.org/".to_string(),
        headers: Vec::new(),
        body: Vec::new(),
        max_time_secs: 1,
        max_bytes: None,
        max_redirects: None,
        follow_redirects: false,
        public_only: false,
        https_only: false,
        sealed: false,
        http2: false,
        digest: None,
    }
}

#[test]
fn every_way_out_its_policy_does_not_offer_is_refused_and_kept() {
    let mut state = state();

    let refused = [
        state.fetch(asking("page")).unwrap_err(),
        state
            .download(asking("file"), "/data/file".to_string())
            .unwrap_err(),
        state
            .fetch_pinned(asking("pinned"), "key".to_string())
            .unwrap_err(),
        state.peer_key(asking("key")).unwrap_err(),
    ];

    assert_eq!(
        refused,
        [
            "page is not declared",
            "this component may not download to a file",
            "this component may not pin a key",
            "this component may not read a server's key",
        ]
    );
    let kept: Vec<Outcome> = state.fetches.into_iter().map(|kept| kept.outcome).collect();
    assert_eq!(kept, refused.map(Outcome::Blocked));
}

struct Everything {
    withdrawn: Mutex<Vec<u64>>,
}

impl Databases for Everything {
    fn open(&self, _path: &str) -> Result<Box<dyn SqlConnection>, sql::Failure> {
        Ok(Box::new(Echo))
    }
}

struct Echo;

impl SqlConnection for Echo {
    fn run(
        &mut self,
        statement: &str,
        _params: &[sql::Value],
    ) -> Result<sql::Outcome, sql::Failure> {
        Err(refused(format!("run {statement}")))
    }

    fn batch(&mut self, statements: &str) -> Result<(), sql::Failure> {
        Err(refused(format!("batch {statements}")))
    }

    fn snapshot(&mut self, target: &str) -> Result<(), sql::Failure> {
        Err(refused(format!("snapshot {target}")))
    }
}

impl Processes for Everything {
    fn ensure(&self, program: &str) -> Result<(), String> {
        Err(format!("ensure {program}"))
    }

    fn spawn(&self, command: process::Command) -> Result<u64, String> {
        Err(format!("spawn {}", command.program))
    }

    fn wait(&self, child: u64, timeout: Duration) -> Result<Option<i32>, String> {
        Err(format!("wait {child} {timeout:?}"))
    }

    fn read(
        &self,
        child: u64,
        _stream: process::Output,
        max_bytes: u32,
    ) -> Result<Vec<u8>, String> {
        Err(format!("read {child} {max_bytes}"))
    }

    fn kill(&self, child: u64, force: bool) -> Result<(), String> {
        Err(format!("kill {child} {force}"))
    }
}

impl Files for Everything {
    fn canonical(&self, path: &str) -> Option<String> {
        Some(format!("/real{path}"))
    }

    fn copy(&self, source: &str, destination: &str) -> Result<u64, String> {
        Err(format!("copy {source} {destination}"))
    }
}

impl Lan for Everything {
    fn announce(&self, service: lan::Service) -> Result<u64, String> {
        Err(format!("announce {}", service.name))
    }

    fn withdraw(&self, announcement: u64) {
        self.withdrawn.lock().unwrap().push(announcement);
    }

    fn search(&self, target: &str, wait: Duration) -> Result<Vec<lan::Reply>, String> {
        Err(format!("search {target} {wait:?}"))
    }

    fn heard(&self, target: &str) -> Result<Vec<lan::Reply>, String> {
        Err(format!("heard {target}"))
    }

    fn addresses(&self) -> Vec<String> {
        vec!["192.168.1.2".to_string()]
    }
}

fn granted_everything() -> (State, Arc<Everything>) {
    let everything = Arc::new(Everything {
        withdrawn: Mutex::default(),
    });
    let mut state = state();
    state.databases = Some(everything.clone());
    state.processes = Some(everything.clone());
    state.files = Some(everything.clone());
    state.lan = Some(everything.clone());
    (state, everything)
}

fn told(outcome: Result<impl std::fmt::Debug, sql::Failure>) -> String {
    outcome.unwrap_err().message
}

#[test]
fn an_open_connection_carries_each_statement_and_a_closed_one_carries_none() {
    let (mut state, _) = granted_everything();
    let open = state.open("notes".to_string()).unwrap();

    let carried = [
        told(state.run(open, "a".to_string(), Vec::new())),
        told(state.batch(open, "b".to_string())),
        told(state.snapshot(open, "c".to_string())),
    ];
    state.close(open);
    let after = told(state.batch(open, "b".to_string()));

    assert_eq!(carried, ["run a", "batch b", "snapshot c"]);
    assert_eq!(after, "this connection is closed");
}

#[test]
fn what_a_component_asks_of_programs_folders_and_the_local_network_is_passed_on() {
    let (mut state, everything) = granted_everything();
    let router = "router".to_string();
    let service = lan::Service {
        kind: "_http._tcp".to_string(),
        name: "KROMA".to_string(),
        host: router.clone(),
        port: 80,
        properties: Vec::new(),
    };

    let passed_on = [
        state.kill(7, true).unwrap_err(),
        state.copy("/a".to_string(), "/b".to_string()).unwrap_err(),
        state.announce(service).unwrap_err(),
        state.search(router, 20).unwrap_err(),
    ];
    state.withdraw(3);

    assert_eq!(
        passed_on,
        [
            "kill 7 true",
            "copy /a /b",
            "announce KROMA",
            "search router 20ms"
        ]
    );
    assert_eq!(
        state.canonical("/films".to_string()).unwrap(),
        "/real/films"
    );
    assert_eq!(state.addresses(), ["192.168.1.2"]);
    assert_eq!(*everything.withdrawn.lock().unwrap(), [3]);
}

#[test]
fn a_list_of_calls_is_answered_in_order_and_each_fetch_of_one_is_kept() {
    let mut state = state();
    let call = Request {
        method: "GET".to_string(),
        path: "/api/_host/settings".to_string(),
        headers: Vec::new(),
        body: Vec::new(),
    };

    let fetched = state.fetch_all(vec![asking("page"), asking("file")]);
    let mut answered = state.call_all(vec![call.clone()]);
    answered.push(state.call(call));

    let refusals = |answers: Vec<Result<Response, String>>| -> Vec<String> {
        answers.into_iter().map(Result::unwrap_err).collect()
    };
    assert_eq!(
        refusals(fetched),
        ["page is not declared", "file is not declared"]
    );
    assert_eq!(refusals(answered), ["this component has no host API"; 2]);
    assert_eq!(state.fetches.len(), 2);
}
