use kroma::db;
use kroma::points::transcriber;
use kroma::testing::{conformance, ctx, StubHost};
use kroma::{Host, Module};

use crate::WhisperModule;

#[kroma::test]
async fn the_module_answers_the_transcriber_contract() {
    let host = StubHost::with_core(db::testing::temp_pool("whisper-conformance"));
    let app = WhisperModule.points().with_state(Host::from(ctx(host)));

    let report = conformance::<transcriber::Point>(app).await;

    report.assert();
}
