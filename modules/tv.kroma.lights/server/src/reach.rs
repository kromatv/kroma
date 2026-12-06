//! How the module reaches a Hue bridge: from the server, on its own network, or
//! through a signed-in television, on the network of the bridge's home.

use kroma::host::{LanFailure, PinnedRequest};
use kroma::http::{Fetch, PeerKey};
use kroma::prelude::*;
use serde::de::DeserializeOwned;
use serde_json::Value;

use crate::hue::HUE;

const APP_KEY_HEADER: &str = "hue-application-key";

pub enum Reach {
    Server,
    Through { ctx: Ctx, television: String },
}

pub struct Call<'a> {
    pub method: &'static str,
    pub url: String,
    pub body: Option<Value>,
    pub key: Option<&'a PeerKey>,
    pub app_key: Option<&'a str>,
}

pub struct Reply {
    pub status: u16,
    pub body: String,
    pub key: PeerKey,
}

impl Call<'_> {
    pub fn get(url: String) -> Self {
        Self {
            method: "GET",
            url,
            body: None,
            key: None,
            app_key: None,
        }
    }
}

impl Reply {
    pub fn ok(self) -> Result<Self> {
        if (200..300).contains(&self.status) {
            Ok(self)
        } else {
            Err(unreachable(&format!("status {}", self.status)))
        }
    }

    pub fn json<T: DeserializeOwned>(&self) -> Result<T> {
        serde_json::from_str(&self.body).map_err(|error| unreachable(&error.to_string()))
    }
}

fn fetch() -> Fetch {
    Fetch::new().purpose(HUE).max_time(5).no_redirects()
}

pub fn unreachable(error: &str) -> Error {
    tracing::warn!(error, "the Hue bridge did not answer");
    Error::new(StatusCode::BAD_GATEWAY, "lights.bridgeUnreachable")
}

impl Reach {
    pub fn send(&self, call: &Call) -> Result<Reply> {
        match self {
            Self::Server => direct(call).map_err(|error| unreachable(&error.to_string())),
            Self::Through { ctx, television } => through(ctx, television, call),
        }
    }
}

fn direct(call: &Call) -> kroma::anyhow::Result<Reply> {
    let key = match call.key {
        Some(key) => key.clone(),
        None => fetch().peer_key(&call.url)?,
    };
    let mut pinned = fetch().pin_key(key.clone());
    if let Some(app_key) = call.app_key {
        pinned = pinned.header(APP_KEY_HEADER, app_key.to_string());
    }
    let sent = match (call.method, &call.body) {
        ("PUT", Some(body)) => pinned.put_json(&call.url, body),
        ("POST", Some(body)) => pinned.post_json(&call.url, body),
        _ => pinned.get(&call.url),
    }?;
    Ok(Reply {
        status: sent.status,
        body: sent.text(),
        key,
    })
}

fn through(ctx: &Ctx, television: &str, call: &Call) -> Result<Reply> {
    let request = PinnedRequest {
        url: call.url.clone(),
        method: call.method.to_string(),
        headers: call
            .app_key
            .map(|app_key| (APP_KEY_HEADER.to_string(), app_key.to_string()))
            .into_iter()
            .collect(),
        body: call.body.as_ref().map(Value::to_string),
        key: call.key.map(PeerKey::to_string),
    };
    let answer = ctx.lan_request(television, &request).map_err(failed)?;
    let key = answer
        .key
        .parse()
        .map_err(|_| unreachable("the television named no key"))?;
    Ok(Reply {
        status: answer.status,
        body: answer.body,
        key,
    })
}

fn failed(failure: LanFailure) -> Error {
    match failure {
        LanFailure::Absent => Error::new(StatusCode::CONFLICT, "lights.televisionAbsent"),
        LanFailure::Busy | LanFailure::Silent => {
            Error::new(StatusCode::GATEWAY_TIMEOUT, "lights.televisionSilent")
        }
        LanFailure::Declined => Error::new(StatusCode::FORBIDDEN, "lights.televisionDeclined"),
        LanFailure::Refused => Error::bad_request("lights.privateAddress"),
        other => unreachable(&format!("{other:?}")),
    }
}
