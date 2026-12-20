use kroma::points::together;
use kroma::primitives::now_ms;
use kroma::testing::{conformance, TestApp};
use kroma::{Host, Module};

use crate::rooms;
use crate::test_support::watched_at;
use crate::TogetherModule;

#[kroma::test]
async fn the_module_answers_the_together_contract() {
    let app = TestApp::new(TogetherModule);
    rooms::open(&app.ctx(), watched_at(now_ms())).await.unwrap();
    let points = TogetherModule.points().with_state(Host::from(app.ctx()));

    let report = conformance::<together::Point>(points).await;

    report.assert();
}
