mod answer;
#[cfg(not(target_family = "wasm"))]
mod native;
mod route;
mod wire;

use kroma_module_wire::Api;

pub use answer::Answer;
#[cfg(not(target_family = "wasm"))]
pub use native::{API_ARG, native_main};
pub use route::{Route, Spec, body, param};
pub use wire::{Types, Wire, field, object, one_of, skippable};

use crate::{Host, Router};

/// The routes a [`Module`](crate::Module) serves: the ones `routes![..]`
/// collects from route attributes, which its generated client calls, and any
/// plain axum [`Router`], which converts with `.into()` and has no client.
#[derive(Default)]
pub struct Routes {
    router: Router,
    table: Vec<Spec>,
}

impl Routes {
    pub fn new() -> Self {
        Self::default()
    }

    #[doc(hidden)]
    pub fn with(mut self, route: Route) -> Self {
        self.router = self.router.route(route.spec.path, route.handler);
        self.table.push(route.spec);
        self
    }

    /// These routes and `other`'s, attribute routes or a plain [`Router`].
    pub fn merge(mut self, other: impl Into<Routes>) -> Self {
        let other = other.into();
        self.router = self.router.merge(other.router);
        self.table.extend(other.table);
        self
    }

    /// The table of the attribute routes, `None` when there are none.
    pub fn api(&self) -> Option<Api> {
        if self.table.is_empty() {
            return None;
        }
        let mut types = Types::default();
        let routes = self
            .table
            .iter()
            .map(|spec| spec.describe(&mut types))
            .collect();
        Some(Api {
            routes,
            types: types.into_map(),
        })
    }

    pub fn into_router(self) -> Router {
        self.router
    }

    /// The routes over `host`, ready to serve, as [`Router::with_state`].
    pub fn with_state<S>(self, host: Host) -> axum::Router<S> {
        self.router.with_state(host)
    }
}

impl From<Router> for Routes {
    fn from(router: Router) -> Self {
        Self {
            router,
            table: Vec::new(),
        }
    }
}

#[cfg(test)]
mod tests {
    use axum::routing::get;

    use super::*;

    #[test]
    fn routes_with_no_attribute_route_have_no_table() {
        let routes = Routes::new();

        assert!(routes.api().is_none());
    }

    #[test]
    fn a_plain_router_comes_back_out_with_its_routes() {
        let routes = Routes::from(Router::new().route("/health", get(|| async { "ok" })));

        let router = routes.into_router();

        assert!(router.has_routes());
    }
}
