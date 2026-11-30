use kroma::testing::conformance;

use super::{DbHost, db_host};
use crate::serve::acqsearch_routes;

#[tokio::test]
async fn the_routes_answer_the_acquisition_contract() {
    let app = acqsearch_routes::<DbHost>().with_state(db_host());

    conformance::<kroma::points::acquisition::Point>(app).await.assert();
}
