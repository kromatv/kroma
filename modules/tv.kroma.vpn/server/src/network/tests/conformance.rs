use kroma::testing::{conformance, ctx};
use kroma::Module;

use super::configured;
use crate::VpnModule;

#[tokio::test]
async fn the_routes_answer_the_network_contract() {
    let app = VpnModule.points().with_state(ctx(configured()).into());

    conformance::<kroma::points::network::Point>(app)
        .await
        .assert();
}
