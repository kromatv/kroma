use std::collections::BTreeMap;
use std::sync::{Arc, Mutex};

use serde_json::{json, Value};

use super::*;

const CORE_POINTS: &str = include_str!("../../../../kroma/points/core.json");
const REFUSED: &str = "400 Bad Request together.notInRoom";

type Sent = Arc<Mutex<Vec<Value>>>;

fn methods() -> serde_json::Map<String, Value> {
    let contract: Value = serde_json::from_str(CORE_POINTS).unwrap();
    contract["points"][POINT]["methods"]
        .as_object()
        .cloned()
        .unwrap()
}

fn examples() -> Vec<(String, Value)> {
    methods()
        .into_iter()
        .flat_map(|(method, stated)| {
            let examples = stated["examples"].as_array().cloned().unwrap_or_default();
            examples
                .into_iter()
                .map(move |example| (method.clone(), example))
        })
        .collect()
}

fn enveloped(example: &Value) -> Value {
    match example.get("answer") {
        Some(answer) => json!({ "Ok": answer }),
        None => json!({ "Err": REFUSED }),
    }
}

fn answering(answer: Value) -> (Together, Sent) {
    let sent: Sent = Arc::default();
    let seen = sent.clone();
    let point = Point::stub(POINT, move |_, body| {
        seen.lock().unwrap().push(body.clone());
        Some(answer.clone())
    });
    (Together::new(point), sent)
}

fn read<T: DeserializeOwned>(value: &Value) -> T {
    serde_json::from_value(value.clone()).unwrap_or_else(|e| panic!("{value} does not read: {e}"))
}

fn text(value: &Value) -> String {
    read(value)
}

fn as_json<T: Serialize>(answer: Result<T, Unanswered>) -> Result<Value, Unanswered> {
    answer.map(|answer| json!(answer))
}

fn started(together: &Together, ask: &Value) -> Result<Value, Unanswered> {
    let start = Start {
        by: &read(&ask["by"]),
        item_id: &text(&ask["itemId"]),
        position_ms: read(&ask["positionMs"]),
        invite: &read::<Vec<Watcher>>(&ask["invite"]),
    };
    as_json(together.start(&start))
}

fn answered_with_a_room(
    together: &Together,
    method: &str,
    ask: &Value,
) -> Option<Result<Value, Unanswered>> {
    let room = || read::<RoomId>(&ask["roomId"]);
    let user = || text(&ask["userId"]);
    Some(match method {
        "start" => started(together, ask),
        "room" => as_json(together.room(&room(), &user())),
        "rooms" => as_json(together.rooms(&user())),
        "join" => as_json(together.join(&room(), &read(&ask["by"]))),
        "command" => as_json(together.command(&room(), &user(), &read(&ask["command"]))),
        _ => return None,
    })
}

fn settled(together: &Together, method: &str, ask: &Value) -> Result<(), Unanswered> {
    let room = read::<RoomId>(&ask["roomId"]);
    let user = || text(&ask["userId"]);
    match method {
        "leave" => together.leave(&room, &user()),
        "decline" => together.decline(&room, &user()),
        "invite" => together.invite(
            &room,
            &text(&ask["by"]),
            &read::<Vec<Watcher>>(&ask["invite"]),
        ),
        "report" => together.report(&room, &user(), &read(ask)),
        "react" => together.react(&room, &read(&ask["by"]), read(&ask["reaction"])),
        "message" => together.message(&room, &read(&ask["by"]), &text(&ask["text"])),
        other => panic!("the core calls no together method {other}"),
    }
}

fn asked_by_the_core((method, example): &(String, Value)) -> (Value, Result<Value, Unanswered>) {
    let (together, sent) = answering(enveloped(example));
    let ask = &example["ask"];
    let answer = answered_with_a_room(&together, method, ask)
        .unwrap_or_else(|| as_json(settled(&together, method, ask)));
    let sent = sent.lock().unwrap().pop().unwrap_or_default();
    (sent, answer)
}

fn as_stated(example: &Value) -> Result<Value, Unanswered> {
    match example.get("answer") {
        Some(answer) => Ok(answer.clone()),
        None => Err(Unanswered::Refused(REFUSED.into())),
    }
}

fn room_answer() -> Value {
    methods()["room"]["examples"][0]["answer"].clone()
}

fn a_room() -> RoomId {
    RoomId::try_from("r-7".to_string()).unwrap()
}

#[test]
fn every_together_example_asks_what_the_core_sends_and_answers_what_it_reads() {
    let examples = examples();
    let stated: Vec<(Value, Result<Value, Unanswered>)> = examples
        .iter()
        .map(|(_, example)| (example["ask"].clone(), as_stated(example)))
        .collect();

    let asked: Vec<(Value, Result<Value, Unanswered>)> =
        examples.iter().map(asked_by_the_core).collect();

    assert_eq!(asked, stated);
}

#[test]
fn every_together_method_is_one_the_core_calls_within_the_seconds_the_contract_gives_it() {
    let core: BTreeMap<String, Option<u64>> = [
        START, ROOM, ROOMS, JOIN, LEAVE, DECLINE, INVITE, COMMAND, REPORT, REACT, MESSAGE,
    ]
    .iter()
    .map(|method| {
        (
            method.name.to_string(),
            Some(u64::from(method.allowance.seconds)),
        )
    })
    .collect();

    let stated: BTreeMap<String, Option<u64>> = methods()
        .into_iter()
        .map(|(method, stated)| (method, stated["limits"]["seconds"].as_u64()))
        .collect();

    assert_eq!(stated, core);
}

#[test]
fn a_point_nothing_answers_is_absent() {
    let together = Together::new(Point::absent(POINT));

    let room = together.room(&a_room(), "u-2");

    assert!(!together.live());
    assert_eq!(room, Err(Unanswered::Absent));
}

#[test]
fn an_answer_past_what_the_method_allows_is_a_failure() {
    let mut room = room_answer();
    room["members"] = json!(vec![room["members"][0].clone(); 2000]);
    let (together, _) = answering(json!({ "Ok": room }));

    let read = together.room(&a_room(), "u-2");

    assert!(matches!(read, Err(Unanswered::Failed(_))), "{read:?}");
}

#[test]
fn an_answer_that_is_not_a_room_is_a_failure() {
    let (together, _) = answering(json!({ "Ok": { "id": "r-7" } }));

    let read = together.room(&a_room(), "u-2");

    assert!(matches!(read, Err(Unanswered::Failed(_))), "{read:?}");
}

#[test]
fn a_long_refusal_is_kept_to_three_hundred_characters() {
    let (together, _) = answering(json!({ "Err": "x".repeat(1000) }));

    let refused = together.leave(&a_room(), "u-2");

    assert_eq!(refused, Err(Unanswered::Refused("x".repeat(300))));
}
