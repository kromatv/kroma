use super::*;
use crate::bindings::kroma::module::net::Host as _;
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
