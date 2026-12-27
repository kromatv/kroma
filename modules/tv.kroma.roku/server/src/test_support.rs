//! The catalog JSON the core answers with, the account a session resolves to,
//! and a box and a core that answer inside the test, as every test here reads
//! them.

use std::sync::Arc;

use kroma::domain::{LibraryScope, User};
use kroma::http::{fake, Response};
use kroma::testing::Received;
use serde_json::{json, Value};

use crate::address::DeviceAddress;

pub const INFO: &str = "<serial-number>P0A070000007</serial-number>";

/// A box at `ip`, its control protocol and its installer both answered by
/// `answer`, which gets the last word of the path.
pub fn a_box(ip: &str, answer: fn(&str) -> (u16, &'static str)) -> DeviceAddress {
    for port in [8060, 80] {
        let door = move |call: &Received| answer(call.path().rsplit('/').next().unwrap()).into();
        fake::serve(&format!("http://{ip}:{port}"), Arc::new(door));
    }
    DeviceAddress::parse(ip).expect("a private address")
}

/// The core on the port this process is told of, answering a path with the JSON
/// `answer` gives, or with a 404 for null.
pub fn a_core(answer: fn(&str) -> Value) {
    std::env::set_var("KROMA_CORE_PORT", "4040");
    let door = move |call: &Received| match answer(call.path().trim_start_matches("/api")) {
        Value::Null => Response::new(404, ""),
        body => body.into(),
    };
    fake::serve("http://127.0.0.1:4040", Arc::new(door));
}

pub fn movie() -> Value {
    json!({
        "id": "m1", "kind": "movie", "title": "Dune", "year": 2021,
        "container": "mov,mp4,m4a,3gp,3g2,mj2",
        "metadata": { "overview": "Spice.", "backdropUrl": "https://img/dune.jpg" }
    })
}

pub fn episode() -> Value {
    json!({
        "id": "e3", "kind": "episode", "title": "Chapter 3", "showId": "s1",
        "showTitle": "Andor", "season": 1, "episode": 3, "episodeTitle": "Reckoning",
        "container": "matroska,webm"
    })
}

pub fn show() -> Value {
    json!({ "id": "s1", "title": "Andor", "year": 2022, "episodeCount": 12 })
}

pub fn user(language: Option<&str>) -> User {
    User {
        id: "u1".into(),
        email: "ana@kroma.tv".into(),
        username: "ana".into(),
        avatar_url: None,
        language: language.map(str::to_string),
        audio_language: None,
        subtitle_language: None,
        permissions: Vec::new(),
        libraries: LibraryScope::All,
        created_at: "2026-01-01T00:00:00Z".into(),
        has_pin: false,
    }
}
