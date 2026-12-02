use kroma::prelude::*;
use kroma::serde_json::{Value, json};
use kroma::testing::TestApp;
use kroma::ui::{ActionCall, ActionResult, TitleKind};

struct Subtitles;

impl Module for Subtitles {
    fn routes(&self) -> Routes {
        routes![find_subtitles]
    }
}

#[kroma::post("/actions/find-subtitles")]
async fn find_subtitles(call: ActionCall) -> Result<ActionResult> {
    let found = if call.kind == TitleKind::Movie { 3 } else { 0 };
    Ok(ActionResult::notice("actions.found").with("count", found))
}

#[kroma::test]
async fn an_action_route_reads_the_call_and_answers_a_notice() {
    let app = TestApp::new(Subtitles).signed_in(User::fixture());
    let call = json!({ "slot": "title.actions", "kind": "movie", "id": "m1" });

    let answer: Value = app
        .post("/actions/find-subtitles", call)
        .await
        .expect(200)
        .json();

    assert_eq!(
        answer,
        json!({ "notice": { "key": "actions.found", "params": { "count": 3 } } })
    );
}

#[test]
fn an_action_route_is_described_by_the_call_it_takes_and_the_result_it_answers() {
    let table = serde_json::to_value(Subtitles.routes().api().unwrap()).unwrap();

    assert_eq!(
        table["routes"][0]["body"],
        json!({ "$ref": "#/types/ActionCall" })
    );
    assert_eq!(
        table["routes"][0]["answer"],
        json!({ "$ref": "#/types/ActionResult" })
    );
}
