use super::super::*;
use super::{reply, seeded};
use crate::state::SharedState;
use crate::test_support::{seed_movie, FakeLlm};

fn near(state: &SharedState) -> Vec<String> {
    let near = crate::services::recommend::nearest(state, "itm-0", 99).unwrap();
    near.into_iter().map(|title| title.id).collect()
}

fn answered_with(state: &SharedState, members: &str) -> Option<Suggestion> {
    FakeLlm::always(&reply(members)).configure(state);
    suggest_for(state, "itm-0", 512).unwrap()
}

#[test]
fn without_a_model_there_is_nothing_to_suggest() {
    let state = seeded();
    assert!(suggest_for(&state, "itm-0", 512).unwrap().is_none());
}

#[test]
fn an_unknown_seed_is_not_an_error() {
    let state = seeded();
    let llm = FakeLlm::always(&reply("1,2,3,4"));
    llm.configure(&state);
    assert!(suggest_for(&state, "does-not-exist", 512)
        .unwrap()
        .is_none());
    assert!(
        llm.requests().is_empty(),
        "an unknown seed should cost no request"
    );
}

#[test]
fn a_library_with_too_few_titles_to_choose_among_costs_no_request() {
    let state = crate::test_support::test_state();
    for n in 0..4 {
        seed_movie(&state, &format!("itm-{n}"));
    }
    let llm = FakeLlm::always(&reply("1,2,3"));
    llm.configure(&state);

    assert!(suggest_for(&state, "itm-0", 512).unwrap().is_none());
    assert!(llm.requests().is_empty());
}

#[test]
fn the_model_is_asked_once_and_reads_the_title_and_the_list() {
    let state = seeded();
    let llm = FakeLlm::always(&reply("1,2,3,4"));
    llm.configure(&state);

    suggest_for(&state, "itm-0", 512).unwrap();

    let asked = llm.requests();
    let words = asked[0].to_string();
    assert_eq!(asked.len(), 1);
    assert!(words.contains("The title: \\\"Title itm-0\\\""), "{words}");
    assert!(words.contains("7. Title itm-"), "{words}");
    assert!(!words.contains("8. Title itm-"), "{words}");
}

#[test]
fn the_numbers_are_read_as_the_titles_of_the_list_in_the_order_the_model_gave() {
    let state = seeded();
    let near = near(&state);

    let out = answered_with(&state, "4,2,7,1").expect("a suggestion");

    assert_eq!(out.ids, [3, 1, 6, 0].map(|at: usize| near[at].clone()));
    assert_eq!(
        out.reasons.get("en").map(String::as_str),
        Some("Because they rhyme.")
    );
}

#[test]
fn a_reply_too_thin_to_be_a_rail_is_declined() {
    let state = seeded();

    assert!(answered_with(&state, "1,2,3").is_none());
    assert!(answered_with(&state, "1,2,3,3,99").is_none());
    assert_eq!(answered_with(&state, "1,2,3,4").unwrap().ids.len(), 4);
}

#[test]
fn a_model_that_names_the_whole_list_fills_one_row() {
    let state = seeded();
    for n in 8..40 {
        seed_movie(&state, &format!("itm-{n}"));
    }
    let every: Vec<String> = (1..=30).map(|n| n.to_string()).collect();

    let out = answered_with(&state, &every.join(",")).unwrap();

    assert_eq!(out.ids.len(), 15);
}

#[test]
fn a_reply_that_is_not_json_is_declined_rather_than_failing() {
    let state = seeded();
    let llm = FakeLlm::always("I'd rather not.");
    llm.configure(&state);
    assert!(suggest_for(&state, "itm-0", 512).unwrap().is_none());
    assert_eq!(llm.requests().len(), 2);
}

#[test]
fn a_reply_that_is_not_json_is_asked_for_once_more() {
    let state = seeded();
    let llm = FakeLlm::in_turn(&[r#"{"reason":{"en":"x"},{"#, &reply("1,2,3,4")]);
    llm.configure(&state);

    let out = suggest_for(&state, "itm-0", 512).unwrap().unwrap();

    assert_eq!(out.ids.len(), 4);
    assert_eq!(llm.requests().len(), 2);
}

#[test]
fn a_reply_that_names_too_few_titles_is_not_asked_for_again() {
    let state = seeded();
    let llm = FakeLlm::always(&reply("1,2"));
    llm.configure(&state);

    assert!(suggest_for(&state, "itm-0", 512).unwrap().is_none());
    assert_eq!(llm.requests().len(), 1);
}

#[test]
fn a_blank_reason_is_dropped_rather_than_shown_empty() {
    let state = seeded();
    let llm = FakeLlm::always(r#"{"reason":{"en":"   ","fr":"Parce que."},"members":[1,2,3,4]}"#);
    llm.configure(&state);

    let out = suggest_for(&state, "itm-0", 512)
        .unwrap()
        .expect("a suggestion");
    assert!(
        !out.reasons.contains_key("en"),
        "an empty reason reached the UI"
    );
    assert_eq!(
        out.reasons.get("fr").map(String::as_str),
        Some("Parce que.")
    );
}

#[test]
fn a_reason_the_model_keyed_loosely_is_stored_under_the_locale_it_names() {
    let state = seeded();
    let llm = FakeLlm::always(
        r#"{"reason":{"EN":"Because.","fr_FR":"Parce que.","xx":"?"},"members":[1,2,3,4]}"#,
    );
    llm.configure(&state);

    let out = suggest_for(&state, "itm-0", 512)
        .unwrap()
        .expect("a suggestion");

    let mut keys: Vec<&str> = out.reasons.keys().map(String::as_str).collect();
    keys.sort_unstable();
    assert_eq!(keys, ["en", "fr"]);
    assert_eq!(out.reasons["fr"], "Parce que.");
}
