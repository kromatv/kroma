use kroma::testing::conformance;

use super::app;

#[tokio::test]
async fn the_routes_answer_the_embedder_contract() {
    conformance::<kroma::points::embedder::Point>(app()).await.assert();
}
