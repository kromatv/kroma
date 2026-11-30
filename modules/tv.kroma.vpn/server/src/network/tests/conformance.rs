use kroma::testing::conformance;

use super::configured;
use crate::network::routes;

#[tokio::test]
async fn the_routes_answer_the_network_contract() {
    let app = routes::<kroma::testing::StubHost>().with_state(configured());

    conformance::<kroma::points::network::Point>(app).await.assert();
}
