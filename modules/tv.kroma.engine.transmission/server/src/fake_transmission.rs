use std::sync::atomic::{AtomicUsize, Ordering};

use kroma::http::Response;
use kroma::testing::{FakeUpstream, Received};
use serde_json::{json, Value};

use crate::rpc::SESSION_HEADER;
use crate::torrents::{AddArgs, Client};
use crate::Transmission;

pub(crate) struct Call {
    pub(crate) method: String,
    pub(crate) args: Value,
    pub(crate) session: Option<String>,
    pub(crate) auth: Option<String>,
}

impl From<&Received> for Call {
    fn from(call: &Received) -> Self {
        let sent: Value = call.json();
        let header = |name| call.header(name).map(str::to_string);
        Self {
            method: sent["method"].as_str().unwrap_or_default().to_string(),
            args: sent["arguments"].clone(),
            session: header(SESSION_HEADER),
            auth: header("authorization"),
        }
    }
}

pub(crate) struct Reply;

impl Reply {
    pub(crate) fn ok(arguments: Value) -> Response {
        json!({ "result": "success", "arguments": arguments }).into()
    }

    // 200 with a non-"success" result: how Transmission reports most errors.
    pub(crate) fn refuses(result: &str) -> Response {
        json!({ "result": result }).into()
    }

    // The CSRF challenge: 409 carrying the session id to replay with.
    pub(crate) fn challenge(sid: &str) -> Response {
        Response::new(409, "Conflict").with_header(SESSION_HEADER, sid)
    }
}

pub(crate) struct FakeTransmission(FakeUpstream);

impl FakeTransmission {
    pub(crate) fn start(
        route: impl Fn(&str, &Value, usize) -> Response + Send + Sync + 'static,
    ) -> Self {
        let answered = AtomicUsize::new(0);
        let answer = move |received: &Received| {
            let call = Call::from(received);
            let n = answered.fetch_add(1, Ordering::Relaxed) + 1;
            route(&call.method, &call.args, n)
        };
        Self(FakeUpstream::new().post("/transmission/rpc", answer))
    }

    pub(crate) fn client(&self) -> Transmission {
        Transmission::new(&Client {
            url: self.0.url(),
            username: "admin".into(),
            password: "secret".into(),
            ..Client::default()
        })
    }

    pub(crate) fn anonymous(&self) -> Transmission {
        Transmission::new(&Client {
            url: self.0.url(),
            ..Client::default()
        })
    }

    pub(crate) fn calls(&self) -> Vec<Call> {
        self.0.requests().iter().map(Call::from).collect()
    }
}

pub(crate) fn add_req(magnet: &str, label: &str) -> AddArgs {
    AddArgs {
        magnet_or_url: magnet.into(),
        download_dir: Some("/data/incoming".into()),
        label: label.into(),
        ..AddArgs::default()
    }
}
