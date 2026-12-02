use std::sync::Mutex;

use serde_json::json;

use super::*;
use crate::point::StubFn;

const PICKS: &str = "tv.x.picks";
const FRIENDS: &str = "org.example.friends";
const CORE_POINTS: &str = include_str!("../../../../kroma/points/core.json");

type Asked = Arc<Mutex<Vec<Value>>>;

fn answering(answer: Value) -> StubFn {
    Arc::new(move |_, _| Some(answer.clone()))
}

fn recording(asked: &Asked, answer: Value) -> StubFn {
    let asked = asked.clone();
    Arc::new(move |_, body| {
        asked.lock().unwrap().push(body.clone());
        Some(answer.clone())
    })
}

fn home_rows(modules: Vec<(&str, StubFn)>) -> HomeRows {
    HomeRows::new(Point::stubs(POINT, modules), Arc::new(|_| Vec::new()))
}

fn row(id: &str, ids: &[&str]) -> Value {
    json!({ "id": id, "title": { "key": "rows.title" }, "ids": ids })
}

fn ok(rows: Vec<Value>) -> Value {
    json!({ "Ok": { "rows": rows } })
}

fn named(rows: &[ModuleRow]) -> Vec<(&str, &str)> {
    rows.iter()
        .map(|row| (row.module.as_str(), row.id.as_str()))
        .collect()
}

fn method() -> Value {
    let contract: Value = serde_json::from_str(CORE_POINTS).unwrap();
    contract["points"][POINT]["methods"][METHOD].clone()
}

#[test]
fn every_module_answering_adds_its_rows_in_the_order_the_host_gives() {
    let rows = home_rows(vec![
        (PICKS, answering(ok(vec![row("tonight", &["m1"])]))),
        (FRIENDS, answering(ok(vec![row("watching", &["m2"])]))),
    ]);

    let found = rows.rows("u-1", "en", &Arrangement::default());

    assert_eq!(named(&found), [(PICKS, "tonight"), (FRIENDS, "watching")]);
}

#[test]
fn the_module_the_admin_put_first_fills_the_rows_and_a_hidden_one_is_not_asked() {
    let asked: Asked = Arc::default();
    let two = || ok(vec![row("a", &["m1"]), row("b", &["m2"])]);
    let rows = home_rows(vec![
        ("tv.x.hidden", recording(&asked, two())),
        (PICKS, answering(two())),
        ("tv.x.late", answering(two())),
        (FRIENDS, answering(two())),
    ]);
    let arrangement = Arrangement {
        order: vec![FRIENDS.to_string()],
        hidden: vec!["tv.x.hidden".to_string()],
    };

    let found = rows.rows("u-1", "en", &arrangement);

    assert_eq!(
        named(&found),
        [(FRIENDS, "a"), (FRIENDS, "b"), (PICKS, "a"), (PICKS, "b")]
    );
    assert!(asked.lock().unwrap().is_empty());
}

#[test]
fn a_module_adds_at_most_two_rows_of_at_most_forty_titles() {
    let many: Vec<String> = (0..50).map(|n| format!("m{n}")).collect();
    let many: Vec<&str> = many.iter().map(String::as_str).collect();
    let rows = home_rows(vec![(
        PICKS,
        answering(ok(vec![row("a", &many), row("b", &many), row("c", &many)])),
    )]);

    let found = rows.rows("u-1", "en", &Arrangement::default());

    assert_eq!(named(&found), [(PICKS, "a"), (PICKS, "b")]);
    assert!(found.iter().all(|row| row.ids.len() == MAX_IDS));
}

#[test]
fn the_modules_add_four_rows_in_all_and_the_next_module_is_not_asked() {
    let asked: Asked = Arc::default();
    let two = || ok(vec![row("a", &["m1"]), row("b", &["m2"])]);
    let rows = home_rows(vec![
        (PICKS, answering(two())),
        (FRIENDS, answering(two())),
        ("tv.x.late", recording(&asked, two())),
    ]);

    let found = rows.rows("u-1", "en", &Arrangement::default());

    assert_eq!(found.len(), MAX_ALL_ROWS);
    assert!(asked.lock().unwrap().is_empty());
}

#[test]
fn a_row_named_out_of_kebab_case_or_twice_or_with_no_title_is_left_out() {
    let untitled = json!({ "id": "untitled", "ids": ["m1"] });
    let rows = home_rows(vec![(
        PICKS,
        answering(ok(vec![
            row("Tonight!", &["m1"]),
            row("tonight", &["m1"]),
            row("tonight", &["m2"]),
            untitled,
            row(&"x".repeat(65), &["m1"]),
            row("later-on", &["m3"]),
        ])),
    )]);

    let found = rows.rows("u-1", "en", &Arrangement::default());

    assert_eq!(named(&found), [(PICKS, "tonight"), (PICKS, "later-on")]);
    assert_eq!(found[0].ids, ["m1"]);
}

#[test]
fn a_module_that_fails_refuses_or_answers_too_much_adds_no_row() {
    let huge: Vec<String> = (0..9_000).map(|n| format!("m{n}")).collect();
    let huge: Vec<&str> = huge.iter().map(String::as_str).collect();
    let rows = home_rows(vec![
        ("tv.x.failing", Arc::new(|_, _| None)),
        (
            "tv.x.refusing",
            answering(json!({ "Err": "no rows today" })),
        ),
        ("tv.x.unreadable", answering(json!({ "Ok": { "rows": 3 } }))),
        ("tv.x.huge", answering(ok(vec![row("all", &huge)]))),
        (PICKS, answering(ok(vec![row("tonight", &["m1"])]))),
    ]);

    let found = rows.rows("u-1", "en", &Arrangement::default());

    assert_eq!(named(&found), [(PICKS, "tonight")]);
}

#[test]
fn no_module_is_asked_once_the_time_for_the_home_is_spent() {
    let asked = Asked::default();
    let rows = home_rows(vec![(
        PICKS,
        recording(&asked, ok(vec![row("tonight", &["m1"])])),
    )]);
    let ask = Ask {
        user_id: "u-1",
        locale: "en",
        page: PAGE,
        limit: MAX_ROWS,
    };

    let found = rows.rows_within(&ask, &Arrangement::default(), Duration::ZERO);

    assert!(found.is_empty());
    assert!(asked.lock().unwrap().is_empty());
}

#[test]
fn a_rows_words_are_the_modules_own_in_the_viewers_language() {
    let catalogs: Catalogs = Arc::new(|_| {
        vec![
            (
                "en".into(),
                r#"{ "rows.tonight": "{count} for tonight", "rows.why": "From {service}" }"#.into(),
            ),
            (
                "fr".into(),
                r#"{ "rows.tonight": "{count} pour ce soir" }"#.into(),
            ),
        ]
    });
    let answer = json!({ "Ok": { "rows": [{
        "id": "tonight",
        "title": { "key": "rows.tonight", "params": { "count": 12 } },
        "reason": { "key": "rows.why", "params": { "service": "Trakt" } },
        "ids": ["m1"]
    }] } });
    let rows = HomeRows::new(
        Point::stubs(POINT, vec![(PICKS, answering(answer))]),
        catalogs,
    );

    let found = rows.rows("u-1", "fr", &Arrangement::default());

    assert_eq!(found[0].title, "12 pour ce soir");
    assert_eq!(found[0].reason.as_deref(), Some("From Trakt"));
}

type Read = Vec<(String, Vec<String>)>;

fn asked_by_the_core(example: &Value) -> (Value, Read) {
    let asked = Asked::default();
    let rows = home_rows(vec![(
        PICKS,
        recording(&asked, json!({ "Ok": example["answer"] })),
    )]);
    let ask = &example["ask"];
    let found = rows.rows(
        ask["userId"].as_str().unwrap(),
        ask["locale"].as_str().unwrap(),
        &Arrangement::default(),
    );
    let read = found.into_iter().map(|row| (row.id, row.ids)).collect();
    let sent = asked.lock().unwrap()[0].clone();
    (sent, read)
}

fn as_stated(example: &Value) -> Read {
    let answer: Answer = serde_json::from_value(example["answer"].clone()).unwrap();
    answer
        .rows
        .into_iter()
        .map(|row| (row.id, row.ids))
        .collect()
}

#[test]
fn every_home_row_example_asks_what_the_core_sends_and_answers_what_it_reads() {
    let examples = method()["examples"].as_array().cloned().unwrap();
    let asks: Vec<Value> = examples
        .iter()
        .map(|example| example["ask"].clone())
        .collect();
    let stated: Vec<Read> = examples.iter().map(as_stated).collect();

    let (sent, read): (Vec<Value>, Vec<Read>) = examples.iter().map(asked_by_the_core).unzip();

    assert_eq!(sent, asks);
    assert_eq!(read, stated);
}

#[test]
fn the_core_waits_on_a_module_the_seconds_and_takes_the_rows_the_contract_states() {
    let method = method();

    let stated = (
        method["limits"]["seconds"].as_u64(),
        method["examples"][0]["ask"]["limit"].as_u64(),
    );

    assert_eq!(
        stated,
        (Some(u64::from(ROWS.seconds)), u64::try_from(MAX_ROWS).ok())
    );
}
