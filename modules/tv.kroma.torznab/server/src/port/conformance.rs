use kroma::testing::conformance;

use super::routes;

mod indexer {
    kroma::contract!("tv.kroma.indexer");
}

#[tokio::test]
async fn the_routes_answer_the_indexer_engine_contract() {
    let app = routes::<()>().with_state(());

    conformance::<indexer::engine::Point>(app).await.assert();
}
