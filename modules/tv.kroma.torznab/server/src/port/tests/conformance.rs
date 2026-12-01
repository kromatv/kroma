use std::sync::Arc;

use kroma::testing::{StubHost, conformance};
use kroma::{Host, Module};

use crate::TorznabModule;
use crate::indexer::engine;

#[kroma::test]
async fn the_module_answers_the_indexer_engine_contract() {
    let host: Host = Arc::new(StubHost::new());
    let app = TorznabModule.points().with_state(host);

    let report = conformance::<engine::Point>(app).await;

    report.assert();
}
