use std::sync::Arc;

use kroma::testing::{StubHost, conformance};
use kroma::{Host, Module};

use crate::TransmissionModule;
use crate::torrents::client;

#[kroma::test]
async fn the_module_answers_the_torrents_client_contract() {
    let host: Host = Arc::new(StubHost::new());
    let app = TransmissionModule.points().with_state(host);

    let report = conformance::<client::Point>(app).await;

    report.assert();
}
