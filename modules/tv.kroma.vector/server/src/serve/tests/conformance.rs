use kroma::points::embedder;
use kroma::testing::{conformance, ctx, StubHost};
use kroma::{Host, Module};

use crate::VectorModule;

#[kroma::test]
async fn the_module_answers_the_embedder_contract() {
    let app = VectorModule
        .points()
        .with_state(Host::from(ctx(StubHost::new())));

    let report = conformance::<embedder::Point>(app).await;

    report.assert();
}
