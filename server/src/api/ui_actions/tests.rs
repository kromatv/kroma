use serde_json::json;

use super::*;

fn core_words() -> Wording<'static> {
    Wording::of(None)
}

#[test]
fn an_open_answer_to_a_path_of_the_app_is_passed_on() {
    let answer = ActionResult::open("/movies/m1");

    let sent = outcome(answer, &core_words(), "en");

    assert_eq!(
        sent,
        Some(ActionOutcome::Open {
            to: "/movies/m1".into()
        })
    );
}

#[test]
fn an_open_answer_that_leaves_the_app_is_not_an_outcome() {
    let leaving = [
        "https://elsewhere.example",
        "//elsewhere.example",
        "/\\elsewhere.example",
        "movies",
    ];

    let sent: Vec<Option<ActionOutcome>> = leaving
        .into_iter()
        .map(|to| outcome(ActionResult::open(to), &core_words(), "en"))
        .collect();

    assert_eq!(sent, [None, None, None, None]);
}

#[test]
fn a_refresh_answer_is_a_refresh_outcome() {
    let sent = outcome(ActionResult::refresh(), &core_words(), "en");

    assert_eq!(
        serde_json::to_value(sent).unwrap(),
        json!({ "kind": "refresh" })
    );
}

#[test]
fn every_kind_of_value_reads_as_plain_text() {
    let values = [json!("Dune"), json!(3), json!(true), json!(null)];

    let read: Vec<String> = values.iter().map(plain).collect();

    assert_eq!(read, ["Dune", "3", "true", ""]);
}

#[test]
fn a_video_is_no_kind_an_action_runs_on() {
    let kinds = [Kind::Movie, Kind::Episode, Kind::Video];

    let read: Vec<Option<TitleKind>> = kinds.into_iter().map(title_kind).collect();

    assert_eq!(
        read,
        [Some(TitleKind::Movie), Some(TitleKind::Episode), None]
    );
}
