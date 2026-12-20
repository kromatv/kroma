mod members;
mod people;
mod rooms;

use std::sync::{Arc, Mutex};

use kroma_engine::point::Point;
use kroma_engine::services::together::POINT;
use serde_json::{json, Value};

use crate::api::test_support::{
    demo_library_ids, grant_libraries, seed_session, test_app_with_together, TestApp,
};
use crate::db;
use crate::model::{LibraryScope, MaturityLevel, Permission};

type Asked = Arc<Mutex<Vec<(String, Value)>>>;

struct Household {
    t: TestApp,
    asked: Asked,
}

struct Member {
    id: String,
    token: String,
}

fn room_on(item: &str) -> Value {
    json!({
        "id": "r-7",
        "itemId": item,
        "phase": "playing",
        "anchor": { "positionMs": 120000, "atServerMs": 1766230120000_i64 },
        "seq": 3,
        "members": [{ "userId": "u-1", "name": "Ana", "state": "watching" }]
    })
}

fn started(ask: &Value) -> Value {
    let mut room = room_on(ask["itemId"].as_str().unwrap_or_default());
    room["members"] =
        json!([{ "userId": ask["by"]["userId"], "name": ask["by"]["name"], "state": "loading" }]);
    room
}

fn answer(method: &str, ask: &Value, room: &Value) -> Value {
    match method {
        "start" => json!({ "Ok": started(ask) }),
        "room" | "join" | "command" => json!({ "Ok": room }),
        "rooms" => json!({ "Ok": [room] }),
        _ => json!({ "Ok": null }),
    }
}

fn answering(point: impl Fn(&str, &Value) -> Value + Send + Sync + 'static) -> Household {
    let asked = Asked::default();
    let seen = asked.clone();
    let point = Point::stub(POINT, move |method, ask| {
        seen.lock().unwrap().push((method.to_string(), ask.clone()));
        Some(point(method, ask))
    });
    Household {
        t: test_app_with_together(point),
        asked,
    }
}

fn holding_a_room_on(item: &str) -> Household {
    let room = room_on(item);
    answering(move |method, ask| answer(method, ask, &room))
}

fn refusing() -> Household {
    answering(|_, _| json!({ "Err": "400 Bad Request together.notInRoom" }))
}

impl Household {
    fn member(&self, name: &str) -> Member {
        let email = format!("{name}@test.dev");
        let (id, token) = seed_session(&self.t.state, &email, name, &[Permission::Playback]);
        Member { id, token }
    }

    fn film_watcher(&self, name: &str) -> Member {
        let member = self.member(name);
        grant_libraries(&self.t.state, &member.id, &[demo_library_ids().0]);
        member
    }

    fn kids(&self, name: &str) -> Member {
        let profile = db::NewKidsProfile {
            username: name,
            level: MaturityLevel::Seven,
            libraries: &LibraryScope::All,
        };
        let kid = db::create_kids_profile(&self.t.state.db, &profile).unwrap();
        let token = format!("kids-session-{}", kid.id);
        db::create_session(&self.t.state.db, &token, &kid.id, 9_999_999_999, None).unwrap();
        Member { id: kid.id, token }
    }

    fn methods(&self) -> Vec<String> {
        self.asked
            .lock()
            .unwrap()
            .iter()
            .map(|(method, _)| method.clone())
            .collect()
    }

    fn ask_of(&self, method: &str) -> Value {
        let asked = self.asked.lock().unwrap();
        let found = asked.iter().rev().find(|(name, _)| name == method);
        found.map(|(_, ask)| ask.clone()).unwrap_or_default()
    }
}

fn names(people: &Value) -> Vec<&str> {
    people
        .as_array()
        .into_iter()
        .flatten()
        .filter_map(|watcher| watcher["name"].as_str())
        .collect()
}
