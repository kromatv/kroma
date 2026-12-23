use axum::body::Body;
use axum::http::{header, Method, Request};
use kroma_module_host::HostStorage;
use serde::Serialize;
use tower::ServiceExt;

use super::{ctx, with_state, Declared, StubHost, TestResponse};
use crate::{Ctx, Error, Events, Host, Jobs, Module, Result, User};

mod given;

const SCHEMA_OWNER: &str = "tv.kroma.test";

/// A module served as the host serves it, for a route test: its schema applied
/// to a database of its own, its state built, its routes and its point routes
/// mounted, and calls made as the account [`signed_in`](Self::signed_in) names.
/// Each call holds the module to the purposes its `module.json` declares, and
/// the same test runs as a component.
///
/// ```ignore
/// #[kroma::test]
/// async fn a_note_added_to_a_title_is_listed_for_its_author() {
///     let app = TestApp::new(Notes).signed_in(User::fixture());
///
///     app.post("/notes/movie-1", json!({ "body": "rewatch the ending" })).await.expect(201);
///     let notes: Vec<Note> = app.get("/notes/movie-1").await.json();
///
///     assert_eq!(notes[0].body, "rewatch the ending");
/// }
/// ```
#[derive(Clone)]
pub struct TestApp {
    routes: axum::Router,
    host: StubHost,
    jobs: Jobs,
    events: Events,
    declared: Option<Declared>,
    token: Option<String>,
}

impl TestApp {
    pub fn new(module: impl Module) -> Self {
        Self::with_host(module, StubHost::with_db("kroma-test-app"))
    }

    /// [`new`](Self::new) over `host`, for a test that sets it up first: a
    /// setting, a metadata language, a peer's point. A module with a schema
    /// needs a host built with a database, as [`StubHost::with_db`] is.
    pub fn with_host(module: impl Module, host: StubHost) -> Self {
        Self::declared(module, host, Declared::beside_this_crate())
    }

    pub(crate) fn declared(
        module: impl Module,
        host: StubHost,
        declared: Option<Declared>,
    ) -> Self {
        migrate(&module, &host);
        let defaults = declared.as_ref().map(Declared::defaults);
        let host = host.with_module_settings(defaults.unwrap_or_default());
        let host = with_state(&module, host);
        let routes = module
            .routes()
            .merge(module.points())
            .with_state(Host::from(ctx(host.clone())));
        Self {
            routes,
            host,
            jobs: module.jobs(),
            events: module.events(),
            declared,
            token: None,
        }
    }

    /// This app, its calls made with `user`'s session.
    pub fn signed_in(self, user: User) -> Self {
        let token = format!("test-session-{}", user.id);
        drop(self.host.clone().with_session(&token, user.into_inner()));
        Self {
            token: Some(token),
            ..self
        }
    }

    /// This app, its calls made with no session.
    pub fn anonymous(&self) -> Self {
        Self {
            token: None,
            ..self.clone()
        }
    }

    /// The host behind the module, for what a test reads back: what it
    /// published, the jobs it triggered, the settings it wrote.
    pub fn host(&self) -> &StubHost {
        &self.host
    }

    /// The [`Ctx`] the module's handlers get, for a test that reads the
    /// database the routes wrote.
    pub fn ctx(&self) -> Ctx {
        ctx(self.host.clone())
    }

    /// Runs the job `key` names, as the scheduler does when its time comes.
    pub async fn run_job(&self, key: &str) -> Result {
        Ok(self.jobs.run(key, self.ctx()).await?)
    }

    /// Tells the module that `topic` happened, as the server's bus does, and
    /// waits for its handlers: `event` holds the event's own fields, and its
    /// `type` is added. Panics for a topic the module does not listen to.
    pub async fn emit(&self, topic: &str, event: serde_json::Value) -> Result {
        let heard = self.events.topics();
        assert!(
            heard.contains(&topic),
            "this module does not listen to {topic}, only to {heard:?}"
        );
        let mut event = event;
        event["type"] = topic.into();
        let failures = self.events.failures(self.ctx(), topic, event).await;
        failures.into_iter().next().map_or(Ok(()), Err::<(), Error>)
    }

    pub async fn get(&self, path: &str) -> TestResponse {
        self.call(Method::GET, path, Body::empty()).await
    }

    /// POST `body` as JSON.
    pub async fn post(&self, path: &str, body: impl Serialize) -> TestResponse {
        self.call(Method::POST, path, json_body(&body)).await
    }

    /// PUT `body` as JSON.
    pub async fn put(&self, path: &str, body: impl Serialize) -> TestResponse {
        self.call(Method::PUT, path, json_body(&body)).await
    }

    /// PATCH `body` as JSON.
    pub async fn patch(&self, path: &str, body: impl Serialize) -> TestResponse {
        self.call(Method::PATCH, path, json_body(&body)).await
    }

    pub async fn delete(&self, path: &str) -> TestResponse {
        self.call(Method::DELETE, path, Body::empty()).await
    }

    /// `request` as it is, with this app's session added when it names none.
    pub async fn send(&self, mut request: Request<Body>) -> TestResponse {
        self.authorize(&mut request);
        let call = format!("{} {}", request.method(), request.uri());
        let response = self
            .routes
            .clone()
            .oneshot(request)
            .await
            .expect("a router answers every request");
        TestResponse::read(call, response).await
    }

    fn authorize(&self, request: &mut Request<Body>) {
        let Some(token) = &self.token else {
            return;
        };
        let bearer = format!("Bearer {token}")
            .parse()
            .expect("a test session token is a header value");
        request
            .headers_mut()
            .entry(header::AUTHORIZATION)
            .or_insert(bearer);
    }

    async fn call(&self, method: Method, path: &str, body: Body) -> TestResponse {
        let request = Request::builder()
            .method(method)
            .uri(path)
            .header(header::CONTENT_TYPE, "application/json")
            .body(body)
            .expect("a test request is a valid request");
        self.send(request).await
    }
}

fn json_body(body: &impl Serialize) -> Body {
    Body::from(serde_json::to_vec(body).expect("a test body serializes to JSON"))
}

fn migrate(module: &impl Module, host: &StubHost) {
    let schema = module.schema();
    if schema.baseline.is_empty() && schema.steps.is_empty() {
        return;
    }
    crate::db::migrate_store(host.store(), SCHEMA_OWNER, schema.baseline, schema.steps)
        .expect("apply the module's schema to its test database");
}
