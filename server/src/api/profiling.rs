//! One profiling scope per API request: named by its method and route, closed
//! with its status and body size, and reported back in `Server-Timing` to every
//! caller of a development build and to an administrator of a release build.

use std::sync::Arc;

use axum::body::HttpBody;
use axum::extract::{MatchedPath, OriginalUri, Request, State};
use axum::http::header::HeaderName;
use axum::http::{HeaderValue, Method};
use axum::middleware::Next;
use axum::response::Response;
use kroma_module_supervisor::Supervisor;
use kroma_perf::Finished;

use crate::api::extract::{bearer_from_headers, session_user};
use crate::state::SharedState;

pub(super) mod body;

const SERVER_TIMING: HeaderName = HeaderName::from_static("server-timing");
const TIMING_ALLOW_ORIGIN: HeaderName = HeaderName::from_static("timing-allow-origin");
const NAMED_BY_MODULE: [&str; 2] = ["/api/module/", "/api/admin/m/"];
const BUILD: Build = if cfg!(debug_assertions) {
    Build::Development
} else {
    Build::Release
};

#[derive(Clone, Copy, PartialEq, Eq)]
enum Build {
    Development,
    Release,
}

/// Runs the request inside its own scope. Every statement, span and measured
/// call it makes, on its task or on a thread it carried the scope to, counts
/// toward it. A module's route is named after the module only while it runs,
/// and a method outside the standard ones is named `OTHER`, so nothing made up
/// in a request becomes an entry. Switched off, it only forwards.
pub async fn profile(
    State((state, supervisor)): State<(SharedState, Arc<Supervisor>)>,
    req: Request,
    next: Next,
) -> Response {
    let bearer = bearer_from_headers(req.headers());
    let (mut response, finished) = measured(&supervisor, req, next).await;
    let Some(finished) = finished else {
        return response;
    };
    let is_told = reads_the_cost(&state, bearer, BUILD).await;
    let _ = is_told.then(|| report(&mut response, &finished));
    response
}

/// [`profile`] for what a module asks of the core. Its token is no
/// administrator's session, so the cost is told to nobody and the database is
/// not asked whose token it is.
pub async fn profile_callback(
    State(supervisor): State<Arc<Supervisor>>,
    req: Request,
    next: Next,
) -> Response {
    measured(&supervisor, req, next).await.0
}

async fn measured(
    supervisor: &Supervisor,
    req: Request,
    next: Next,
) -> (Response, Option<Finished>) {
    let profiler = kroma_perf::profiler();
    let route = route_of(&req, |id| supervisor.is_running(id));
    let Some(scope) = profiler.request(method_name(req.method()), &route) else {
        return (next.run(req).await, None);
    };
    let req = body::awaited(req, &scope);
    let response = scope.clone().run(next.run(req)).await;
    let bytes = response.body().size_hint().exact();
    let finished = profiler.finish(&scope, Some(response.status().as_u16()), bytes);
    (response, Some(finished))
}

async fn reads_the_cost(state: &SharedState, bearer: Option<String>, build: Build) -> bool {
    if build == Build::Development {
        return true;
    }
    let Some(token) = bearer else {
        return false;
    };
    matches!(session_user(state, token).await, Ok(Some(user)) if user.is_any_admin())
}

fn report(response: &mut Response, finished: &Finished) {
    let headers = response.headers_mut();
    headers.insert(TIMING_ALLOW_ORIGIN, HeaderValue::from_static("*"));
    let Ok(value) = HeaderValue::from_str(&finished.server_timing()) else { return };
    headers.insert(SERVER_TIMING, value);
}

static NAMED_METHODS: [Method; 7] = [
    Method::GET,
    Method::POST,
    Method::PUT,
    Method::PATCH,
    Method::DELETE,
    Method::HEAD,
    Method::OPTIONS,
];

fn method_name(method: &Method) -> &'static str {
    NAMED_METHODS
        .iter()
        .find(|named| *named == method)
        .map_or("OTHER", Method::as_str)
}

fn route_of(req: &Request, running: impl Fn(&str) -> bool) -> String {
    let matched = req.extensions().get::<MatchedPath>();
    let template = matched.map_or("(unrouted)", MatchedPath::as_str);
    let path = req
        .extensions()
        .get::<OriginalUri>()
        .map_or_else(|| req.uri().path(), |original| original.path());
    module_route(template, path)
        .filter(|(_, id)| running(id))
        .map_or_else(|| template.to_string(), |(prefix, id)| format!("{prefix}{id}/*"))
}

fn module_route<'a>(template: &str, path: &'a str) -> Option<(&'static str, &'a str)> {
    let prefix = NAMED_BY_MODULE
        .into_iter()
        .find(|p| template.starts_with(p))?;
    let id = path.strip_prefix(prefix)?.split('/').next()?;
    Some((prefix, id))
}

#[cfg(test)]
mod tests {
    use std::collections::BTreeMap;
    use std::sync::{Arc, OnceLock};
    use std::time::Duration;

    use axum::Router;
    use axum::body::Body;
    use axum::extract::Request;
    use axum::http::Method;
    use axum::middleware::{Next, from_fn};
    use axum::response::Response;
    use axum::routing::any;
    use kroma_perf::Finished;

    use super::{Build, method_name, module_route, reads_the_cost, report, route_of};
    use crate::api::test_support::test_app;

    fn finished() -> Finished {
        Finished {
            name: "POST /api/auth/reset-request".into(),
            total: Duration::from_millis(3),
            kinds: BTreeMap::new(),
        }
    }

    async fn name_under_api_nest(path: &str) -> String {
        let named = Arc::new(OnceLock::new());
        let seen = named.clone();
        let api = Router::new()
            .route("/module/{id}/{*rest}", any(|| async {}))
            .route_layer(from_fn(move |req: Request, next: Next| {
                let seen = seen.clone();
                async move {
                    seen.get_or_init(|| route_of(&req, |id| id == "tv.kroma.torrents"));
                    next.run(req).await
                }
            }));
        let app = Router::new().nest("/api", api);
        let req = Request::get(path).body(Body::empty()).unwrap();

        tower::ServiceExt::oneshot(app, req).await.unwrap();

        named.get().cloned().unwrap_or_default()
    }

    #[tokio::test]
    async fn a_running_module_under_the_api_nest_is_named_after_its_id() {
        let name = name_under_api_nest("/api/module/tv.kroma.torrents/downloads").await;

        assert_eq!(name, "/api/module/tv.kroma.torrents/*");
    }

    #[tokio::test]
    async fn a_module_that_is_not_running_keeps_the_route_template() {
        let name = name_under_api_nest("/api/module/made.up.module/downloads").await;

        assert_eq!(name, "/api/module/{id}/{*rest}");
    }

    #[test]
    fn a_module_route_names_its_module() {
        let named = module_route(
            "/api/module/{id}/{*rest}",
            "/api/module/tv.kroma.acquisition/requests/12",
        );

        assert_eq!(named, Some(("/api/module/", "tv.kroma.acquisition")));
    }

    #[test]
    fn a_made_up_method_is_named_other() {
        let made_up = Method::from_bytes(b"M1").unwrap();

        let names = [method_name(&made_up), method_name(&Method::GET)];

        assert_eq!(names, ["OTHER", "GET"]);
    }

    #[tokio::test]
    async fn a_release_build_tells_only_an_administrator_what_a_request_cost() {
        let t = test_app();
        let (_, member) = t.member("m");

        let readers = [
            reads_the_cost(&t.state, Some(t.token.clone()), Build::Release).await,
            reads_the_cost(&t.state, Some(member), Build::Release).await,
            reads_the_cost(&t.state, None, Build::Release).await,
        ];

        assert_eq!(readers, [true, false, false]);
    }

    #[tokio::test]
    async fn a_development_build_tells_any_caller_what_a_request_cost() {
        let t = test_app();

        let anonymous = reads_the_cost(&t.state, None, Build::Development).await;

        assert!(anonymous);
    }

    #[test]
    fn the_report_carries_the_server_timing() {
        let mut response = Response::new(Body::empty());

        report(&mut response, &finished());

        assert!(response.headers().contains_key("server-timing"));
    }

    #[test]
    fn any_other_route_keeps_its_template() {
        assert_eq!(
            module_route("/api/shows/{id}", "/api/shows/820ac34e83c11b71"),
            None
        );
    }
}
