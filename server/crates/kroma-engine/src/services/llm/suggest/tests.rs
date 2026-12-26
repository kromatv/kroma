use serde_json::json;

use super::*;
use crate::test_support::{seed_movie, test_state};

mod cache;
mod near;
mod runs;

fn reply(numbers: &str) -> String {
    format!(r#"{{"reason":{{"en":"Because they rhyme."}},"members":[{numbers}]}}"#)
}

fn seeded() -> crate::state::SharedState {
    let state = test_state();
    for n in 0..8 {
        seed_movie(&state, &format!("itm-{n}"));
    }
    state
}

fn alone() -> Near {
    Near::to(&test_state(), "itm-0", MOST_MEMBERS).unwrap()
}

fn seed() -> TitleFull {
    TitleFull {
        id: "itm_dune".into(),
        title: "Dune".into(),
        year: Some(2021),
        kind: "movie".into(),
        rating: Some(8.0),
        genres: vec!["Science Fiction".into(), "Adventure".into()],
        directors: vec!["Denis Villeneuve".into()],
        cast: vec![
            "Timothée Chalamet".into(),
            "Rebecca Ferguson".into(),
            "Oscar Isaac".into(),
            "Josh Brolin".into(),
            "Stellan Skarsgård".into(),
            "Zendaya".into(),
            "Jason Momoa".into(),
        ],
        overview: Some("A noble family becomes embroiled in a war for a desert planet.".into()),
        tagline: None,
    }
}

fn bare() -> TitleFull {
    TitleFull {
        id: "itm_x".into(),
        title: "Untitled".into(),
        year: None,
        kind: "movie".into(),
        rating: None,
        genres: vec![],
        directors: vec![],
        cast: vec![],
        overview: None,
        tagline: None,
    }
}

#[test]
fn asks_for_a_reason_in_every_language_the_app_speaks() {
    let system = rules();
    for locale in i18n::content_locales() {
        assert!(
            system.contains(&format!("\"{locale}\":string")),
            "{locale} missing:\n{system}"
        );
        assert!(system.contains(locale), "{locale} not listed in the codes");
    }
}

#[test]
fn tells_the_model_to_answer_with_numbers_of_the_list_alone() {
    let system = rules();
    assert!(system.contains("the numbers of 8-15 titles"));
    assert!(system.contains("only numbers that are on the list"));
    assert!(system.contains("STRICT JSON only"));
}

#[test]
fn describes_the_seed_the_model_is_reasoning_about() {
    let user = about(&seed(), &alone());
    assert!(user.contains("\"Dune\""));
    assert!(user.contains("(2021)"));
    assert!(user.contains("Denis Villeneuve"));
    assert!(user.contains("Science Fiction"));
}

#[test]
fn sends_only_the_leading_cast() {
    let user = about(&seed(), &alone());
    assert!(
        user.contains("Stellan Skarsgård"),
        "the fifth name is included"
    );
    assert!(!user.contains("Zendaya"), "the sixth is not:\n{user}");
    assert!(!user.contains("Jason Momoa"));
}

#[test]
fn truncates_a_long_synopsis() {
    let mut long = seed();
    long.overview = Some("x".repeat(400));
    let user = about(&long, &alone());
    assert!(user.contains(&"x".repeat(280)));
    assert!(!user.contains(&"x".repeat(281)));
}

#[test]
fn counts_characters_rather_than_bytes_when_truncating() {
    let mut accented = seed();
    accented.overview = Some("é".repeat(400));
    let user = about(&accented, &alone());
    assert!(user.contains(&"é".repeat(280)));
}

#[test]
fn writes_a_dash_for_what_the_title_does_not_have() {
    let user = about(&bare(), &alone());
    assert!(user.contains("- genres: -"), "{user}");
    assert!(user.contains("- director: -"));
    assert!(user.contains("- cast: -"));
    assert!(user.contains("- synopsis: -"));
    assert!(user.contains("\"Untitled\"\n"), "{user}");
}

#[test]
fn parses_a_plain_json_reply() {
    let spec = parse(r#"{"reason":{"en":"Same director."},"members":[3,"4"]}"#).unwrap();
    assert_eq!(spec.members, vec![json!(3), json!("4")]);
    assert_eq!(
        spec.reason.get("en").map(String::as_str),
        Some("Same director.")
    );
}

#[test]
fn parses_a_reply_wrapped_in_prose_or_fences() {
    let fenced = "Sure!\n```json\n{\"members\":[1]}\n```\nHope that helps.";
    assert_eq!(parse(fenced).unwrap().members, vec![1]);
}

#[test]
fn takes_the_outermost_object() {
    let spec = parse(r#"{"reason":{"en":"x","fr":"y"},"members":[1]}"#).unwrap();
    assert_eq!(spec.reason.len(), 2);
    assert_eq!(spec.members, vec![1]);
}

#[test]
fn defaults_the_fields_the_model_left_out() {
    let spec = parse(r#"{"members":[1]}"#).unwrap();
    assert!(spec.reason.is_empty());
    let spec = parse(r#"{"reason":{"en":"x"}}"#).unwrap();
    assert!(spec.members.is_empty());
}

#[test]
fn refuses_a_reply_with_no_object_in_it() {
    for reply in ["", "no json here", "{ unclosed", "closed }", "} {"] {
        assert!(parse(reply).is_none(), "parsed {reply:?}");
    }
}

#[test]
fn refuses_an_object_that_is_not_valid_json() {
    assert!(parse(r#"{"members": [unquoted]}"#).is_none());
}

#[test]
fn suggests_nothing_for_a_title_that_is_not_in_the_catalog() {
    let state = test_state();
    assert!(suggest_for(&state, "itm_nope", 512).unwrap().is_none());
}
