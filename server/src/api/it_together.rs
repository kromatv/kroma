mod call;
mod members;
mod people;
mod rooms;
mod seats;
mod titles;

use axum::http::StatusCode;
use kroma_engine::infra::events::Envelope;
use serde_json::{Value, json};
use tokio::sync::broadcast::Receiver;

use crate::api::test_support::{
    TestApp, demo_item_id, demo_library_ids, grant_libraries, rate_item, seed_session, test_app,
};
use crate::db;
use crate::model::{LibraryScope, MaturityLevel, NotificationEvent, Permission};

struct Household {
    t: TestApp,
}

struct Member {
    id: String,
    token: String,
}

fn household() -> Household {
    Household { t: test_app() }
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

    fn owner(&self) -> Member {
        Member {
            id: self.t.user_id.clone(),
            token: self.t.token.clone(),
        }
    }

    fn picture_of(&self, member: &Member) -> Option<String> {
        let user = db::user_by_id(&self.t.state.db, &member.id).unwrap();
        user.and_then(|person| person.avatar_url)
    }

    async fn call(
        &self,
        (method, uri): (&str, &str),
        by: &Member,
        body: Option<Value>,
    ) -> (StatusCode, Value) {
        self.t.signed_in(&by.token).send(method, uri, body).await
    }

    async fn start(&self, item: &str, invite: &[&Member]) -> Value {
        let ids: Vec<&str> = invite.iter().map(|m| m.id.as_str()).collect();
        let body = json!({ "itemId": item, "invite": ids });
        let (status, room) = self
            .call(("POST", "/api/together/rooms"), &self.owner(), Some(body))
            .await;
        assert_eq!(status, StatusCode::OK, "{room}");
        room
    }

    async fn watched_by(&self, member: &Member) -> Value {
        let film = demo_item_id("Spirited Away");
        rate_item(&self.t.state.db, &film, &[("US", "G")]);
        let room = self.start(&film, &[member]).await;
        self.on_room(&room, ("/join", member), None).await.1
    }

    async fn on_room(
        &self,
        room: &Value,
        (route, by): (&str, &Member),
        body: Option<Value>,
    ) -> (StatusCode, Value) {
        let uri = format!(
            "/api/together/rooms/{}{route}",
            room["id"].as_str().unwrap_or_default()
        );
        self.call(("POST", &uri), by, body).await
    }

    fn invitations_of(&self, member: &Member) -> Vec<db::notifications::StoredNotification> {
        let conn = self.t.state.db.get().unwrap();
        let rows = db::notifications::list_notifications(&conn, &member.id, 10, false).unwrap();
        rows.into_iter()
            .filter(|row| row.event == NotificationEvent::TogetherInvited)
            .collect()
    }
}

fn heard(seen: &mut Receiver<Envelope>, member: &Member, topic: &str) -> Vec<Value> {
    let mut found = Vec::new();
    while let Ok(envelope) = seen.try_recv() {
        let Some(payload) = envelope.payload_for(&member.id) else {
            continue;
        };
        let event: Value = serde_json::from_str(payload).unwrap();
        if event["type"] == topic {
            found.push(event);
        }
    }
    found
}

fn names(people: &Value) -> Vec<&str> {
    people
        .as_array()
        .into_iter()
        .flatten()
        .filter_map(|watcher| watcher["name"].as_str())
        .collect()
}
