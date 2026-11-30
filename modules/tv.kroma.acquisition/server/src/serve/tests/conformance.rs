use kroma::testing::conformance;

use super::*;

#[tokio::test]
async fn the_routes_answer_the_acquisition_contract() {
    let app = points().with_state(Host::from(app().ctx()));

    conformance::<kroma::points::acquisition::Point>(app).await.assert();
}
