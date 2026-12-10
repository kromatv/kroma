use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{Arc, Mutex, PoisonError};

use kroma_http::fake::{self, Received};
use kroma_http::{PeerKey, Response};

type Handler = Arc<dyn Fn(&Received) -> Response + Send + Sync>;

struct Route {
    method: Option<&'static str>,
    path: Option<String>,
    handler: Handler,
}

#[derive(Default)]
struct Table {
    routes: Mutex<Vec<Route>>,
    received: Mutex<Vec<Received>>,
}

impl Table {
    fn answer(&self, call: &Received) -> Response {
        self.received
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .push(call.clone());
        let handler = self.handler_for(call);
        handler.map_or_else(
            || Response::new(404, format!("no route for {} {}", call.method, call.path())),
            |handler| handler(call),
        )
    }

    fn handler_for(&self, call: &Received) -> Option<Handler> {
        let routes = self.routes.lock().unwrap_or_else(PoisonError::into_inner);
        routes
            .iter()
            .find(|route| route.matches(call))
            .map(|route| Arc::clone(&route.handler))
    }
}

impl Route {
    fn matches(&self, call: &Received) -> bool {
        self.method.is_none_or(|method| method == call.method)
            && self.path.as_deref().is_none_or(|path| path == call.path())
    }
}

static NEXT: AtomicUsize = AtomicUsize::new(1);

/// A server the module under test calls, answered inside the test process with
/// no socket: every [`Fetch`](kroma_http::Fetch) call to [`url`](Self::url) is
/// ruled on by the purposes `module.json` declares, recorded, and answered by
/// the first route that matches its method and path, or a `404` naming it. The
/// same test runs natively and as a component.
///
/// ```ignore
/// let sab = FakeUpstream::new().get("/api", |call| json!({ "version": "4.3.2" }));
/// let client = Sabnzbd::new(&sab.url());
/// assert_eq!(sab.requests()[0].query("mode").as_deref(), Some("version"));
/// ```
pub struct FakeUpstream {
    origin: String,
    table: Arc<Table>,
}

impl Default for FakeUpstream {
    fn default() -> Self {
        Self::new()
    }
}

impl FakeUpstream {
    /// A server of its own at `http://upstream-<n>.test`, with no route yet.
    pub fn new() -> Self {
        Self::at("http", "test")
    }

    /// A server of its own at `http://upstream-<n>.local`, a name only a home
    /// network answers: a call made with
    /// [`Fetch::public_only`](kroma_http::Fetch::public_only) never reaches
    /// it, as it would never reach a device at home.
    pub fn local() -> Self {
        Self::at("http", "local")
    }

    /// A server of its own at `https://upstream-<n>.test` whose certificate
    /// carries `key`, for a module that reads it with
    /// [`Fetch::peer_key`](kroma_http::Fetch::peer_key) and pins it. A call
    /// pinned to another key fails as it would against the device.
    pub fn showing(key: &PeerKey) -> Self {
        let upstream = Self::at("https", "test");
        fake::show_key(&upstream.origin, key.clone());
        upstream
    }

    fn at(scheme: &str, domain: &str) -> Self {
        let n = NEXT.fetch_add(1, Ordering::Relaxed);
        let origin = format!("{scheme}://upstream-{n}.{domain}");
        let table = Arc::new(Table::default());
        let answering = Arc::clone(&table);
        fake::serve(&origin, Arc::new(move |call: &Received| answering.answer(call)));
        Self { origin, table }
    }

    /// Where it answers, with no trailing slash.
    pub fn url(&self) -> String {
        self.origin.clone()
    }

    /// Answer `method` calls to `path` (no query string) with `handler`.
    pub fn route<R: Into<Response>>(
        self,
        method: &'static str,
        path: &str,
        handler: impl Fn(&Received) -> R + Send + Sync + 'static,
    ) -> Self {
        self.add(Some(method), Some(path.to_string()), handler)
    }

    pub fn get<R: Into<Response>>(
        self,
        path: &str,
        handler: impl Fn(&Received) -> R + Send + Sync + 'static,
    ) -> Self {
        self.route("GET", path, handler)
    }

    pub fn post<R: Into<Response>>(
        self,
        path: &str,
        handler: impl Fn(&Received) -> R + Send + Sync + 'static,
    ) -> Self {
        self.route("POST", path, handler)
    }

    pub fn put<R: Into<Response>>(
        self,
        path: &str,
        handler: impl Fn(&Received) -> R + Send + Sync + 'static,
    ) -> Self {
        self.route("PUT", path, handler)
    }

    pub fn delete<R: Into<Response>>(
        self,
        path: &str,
        handler: impl Fn(&Received) -> R + Send + Sync + 'static,
    ) -> Self {
        self.route("DELETE", path, handler)
    }

    /// Answer every call no earlier route matched, whatever its method and path.
    pub fn fallback<R: Into<Response>>(
        self,
        handler: impl Fn(&Received) -> R + Send + Sync + 'static,
    ) -> Self {
        self.add(None, None, handler)
    }

    /// Every call received so far, in order.
    pub fn requests(&self) -> Vec<Received> {
        self.table
            .received
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .clone()
    }

    fn add<R: Into<Response>>(
        self,
        method: Option<&'static str>,
        path: Option<String>,
        handler: impl Fn(&Received) -> R + Send + Sync + 'static,
    ) -> Self {
        self.table
            .routes
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .push(Route {
                method,
                path,
                handler: Arc::new(move |call: &Received| handler(call).into()),
            });
        self
    }
}

impl Drop for FakeUpstream {
    fn drop(&mut self) {
        fake::stop(&self.origin);
    }
}

#[cfg(test)]
mod tests;
