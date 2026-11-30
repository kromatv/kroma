use axum::body::Body;
use axum::http::{header, Method, Request};
use kroma_module_host::HostStorage;
use serde::Serialize;
use tower::ServiceExt;

use super::{ctx, with_state, StubHost, TestResponse};
use crate::{Ctx, Host, Module, User};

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
        migrate(&module, &host);
        let host = with_state(&module, host);
        let routes = module
            .routes()
            .merge(module.points())
            .with_state(Host::from(ctx(host.clone())));
        Self {
            routes,
            host,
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
    if module.migrations().is_empty() && module.steps().is_empty() {
        return;
    }
    crate::db::migrate_store(host.store(), SCHEMA_OWNER, module.migrations(), module.steps())
        .expect("apply the module's schema to its test database");
}
