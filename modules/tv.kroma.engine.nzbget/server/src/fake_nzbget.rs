use kroma::http::Response;
use kroma::testing::{FakeUpstream, Received};
use serde_json::{json, Value};

use crate::torrents::Client;
use crate::NzbGet;

pub(crate) struct Call {
    pub(crate) method: String,
    pub(crate) params: Value,
    pub(crate) auth: Option<String>,
}

impl From<&Received> for Call {
    fn from(call: &Received) -> Self {
        let sent: Value = call.json();
        Self {
            method: sent["method"].as_str().unwrap_or_default().to_string(),
            params: sent["params"].clone(),
            auth: call.header("authorization").map(str::to_string),
        }
    }
}

pub(crate) struct Reply;

impl Reply {
    pub(crate) fn ok(result: Value) -> Response {
        json!({ "version": "1.1", "id": 1, "result": result }).into()
    }

    pub(crate) fn fault(message: &str) -> Response {
        let error = json!({ "name": "JSONRPCError", "code": 1, "message": message });
        json!({ "version": "1.1", "error": error }).into()
    }
}

pub(crate) struct FakeNzbGet(FakeUpstream);

impl FakeNzbGet {
    pub(crate) fn start(route: impl Fn(&str, &Value) -> Response + Send + Sync + 'static) -> Self {
        let answer = move |received: &Received| {
            let call = Call::from(received);
            route(&call.method, &call.params)
        };
        Self(FakeUpstream::new().post("/jsonrpc", answer))
    }

    pub(crate) fn client(&self) -> NzbGet {
        NzbGet::new(&Client {
            url: format!("{}/", self.0.url()),
            username: "admin".into(),
            password: "secret".into(),
            ..Client::default()
        })
    }

    pub(crate) fn anonymous(&self) -> NzbGet {
        NzbGet::new(&Client {
            url: self.0.url(),
            ..Client::default()
        })
    }

    pub(crate) fn calls(&self) -> Vec<Call> {
        self.0.requests().iter().map(Call::from).collect()
    }
}
