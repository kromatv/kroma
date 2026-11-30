use std::future::{Future, IntoFuture};
use std::marker::PhantomData;
use std::pin::Pin;

use kroma_module_host::test_serve;
use serde_json::Value;

use super::probe::{Probe, Wire};
use super::report::Report;
use crate::point::{Contract, Method, MethodInfo};

/// Runs every method of `C` against `app`, a provider's routes with their
/// state applied, generated or hand-written: is it mounted, does it answer in
/// its envelope, does it read `{}`, an empty body and an ask with an unknown
/// key, and does the contract read everything it answers. Await it for the
/// [`Report`].
pub fn conformance<C: Contract>(app: axum::Router) -> Conformance<C> {
    Conformance {
        app,
        asks: Vec::new(),
        contract: PhantomData,
    }
}

/// A [`conformance`] run, before it is awaited.
pub struct Conformance<C> {
    app: axum::Router,
    asks: Vec<(&'static str, Value)>,
    contract: PhantomData<fn() -> C>,
}

impl<C: Contract> Conformance<C> {
    /// Asks `M` with `ask` instead of the contract's examples.
    pub fn with_ask<M: Method<Contract = C>>(mut self, ask: M::Ask) -> Self {
        let ask = serde_json::to_value(ask).expect("an ask is JSON");
        self.asks.push((M::NAME, ask));
        self
    }

    async fn run(self) -> Report {
        let resolve = test_serve::serve(self.app, ()).await;
        let asks = self.asks;
        test_serve::blocking(move || {
            let (base, token) = resolve().expect("the routes are served");
            let wire = Wire {
                base,
                token,
                point: C::POINT,
            };
            let mut report = Report::new(C::POINT);
            for info in C::methods() {
                Probe::new(&wire, info, &mut report).check(&asks_for(info, &asks));
            }
            report
        })
        .await
    }
}

impl<C: Contract> IntoFuture for Conformance<C> {
    type Output = Report;
    type IntoFuture = Pin<Box<dyn Future<Output = Report> + Send>>;

    fn into_future(self) -> Self::IntoFuture {
        Box::pin(self.run())
    }
}

fn asks_for(info: &MethodInfo, overrides: &[(&'static str, Value)]) -> Vec<Value> {
    let given: Vec<Value> = overrides
        .iter()
        .filter(|(name, _)| *name == info.name)
        .map(|(_, ask)| ask.clone())
        .collect();
    if !given.is_empty() {
        return given;
    }
    let examples: Vec<Value> = info
        .examples
        .iter()
        .filter_map(|example| serde_json::from_str(example.ask?).ok())
        .collect();
    match examples.is_empty() {
        true => vec![info.default_ask()],
        false => examples,
    }
}
