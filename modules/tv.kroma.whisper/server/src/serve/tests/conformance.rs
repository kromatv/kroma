use kroma::testing::{StubHost, conformance};
use kroma_module_sdk::db;

use crate::serve::whisper_routes;

#[tokio::test]
async fn the_routes_answer_the_transcriber_contract() {
    let host = StubHost::with_core(db::testing::temp_pool("whisper-conformance"));
    let app = whisper_routes::<StubHost>().with_state(host);

    conformance::<kroma::points::transcriber::Point>(app).await.assert();
}
