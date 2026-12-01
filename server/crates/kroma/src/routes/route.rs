use axum::routing::MethodRouter;
use kroma_module_wire::{ApiParam, ApiRoute};
use serde_json::Value;

use crate::Host;
use crate::routes::{Types, Wire};

type Describe = fn(&mut Types) -> Value;

/// What a route attribute knows of its handler, for the module's api table.
pub struct Spec {
    pub name: &'static str,
    pub method: &'static str,
    pub path: &'static str,
    pub requires: Option<&'static str>,
    pub params: Vec<(&'static str, Describe)>,
    pub body: Option<Describe>,
    pub answer: fn(&mut Types) -> Option<Value>,
}

impl Spec {
    pub(crate) fn describe(&self, types: &mut Types) -> ApiRoute {
        ApiRoute {
            name: self.name.to_string(),
            method: self.method.to_string(),
            path: self.path.to_string(),
            requires: self.requires.map(str::to_string),
            params: self
                .params
                .iter()
                .map(|(name, describe)| ApiParam {
                    name: name.to_string(),
                    schema: describe(types),
                })
                .collect(),
            body: self.body.map(|describe| describe(types)),
            answer: (self.answer)(types),
        }
    }
}

/// One path parameter of a [`Spec`].
pub fn param<T: Wire>(name: &'static str) -> (&'static str, Describe) {
    (name, T::schema)
}

/// The JSON body of a [`Spec`].
pub fn body<T: Wire>() -> Option<Describe> {
    Some(T::schema)
}

/// One attribute route: its handler, and what [`Spec`] says of it.
pub struct Route {
    pub(crate) spec: Spec,
    pub(crate) handler: MethodRouter<Host>,
}

impl Route {
    pub fn new(spec: Spec, handler: MethodRouter<Host>) -> Self {
        Self { spec, handler }
    }
}
