use kroma_module_wire::{NetworkOffer, PolicyAsk, PolicyVerdict};
use serde::de::DeserializeOwned;

use super::*;
use crate::services::embeddings::{self, Meta};

const CORE_POINTS: &str = include_str!("../../../../../kroma/points/core.json");

fn methods(point: &str) -> serde_json::Map<String, Value> {
    let contract: Value = serde_json::from_str(CORE_POINTS).unwrap();
    contract["points"][point]["methods"]
        .as_object()
        .cloned()
        .unwrap_or_else(|| panic!("core.json has no point {point}"))
}

fn examples(point: &str) -> Vec<(String, Value)> {
    methods(point)
        .into_iter()
        .flat_map(|(method, stated)| {
            let examples = stated["examples"].as_array().cloned().unwrap_or_default();
            examples
                .into_iter()
                .map(move |example| (method.clone(), example))
        })
        .collect()
}

fn read<T: DeserializeOwned>(value: &Value) -> T {
    serde_json::from_value(value.clone()).unwrap_or_else(|e| panic!("{value} does not read: {e}"))
}

fn rewritten<T: DeserializeOwned + Serialize>(value: &Value) -> Value {
    serde_json::to_value(read::<T>(value)).unwrap()
}

fn ask_of(example: &Value) -> Value {
    example.get("ask").cloned().unwrap_or_else(|| json!({}))
}

fn covers(written: &Value, stated: &Value) -> bool {
    match (written, stated) {
        (Value::Object(written), Value::Object(stated)) => stated.iter().all(|(key, value)| {
            value.is_null() || written.get(key).is_some_and(|w| covers(w, value))
        }),
        (Value::Array(written), Value::Array(stated)) => {
            written.len() == stated.len() && written.iter().zip(stated).all(|(w, s)| covers(w, s))
        }
        _ => written == stated,
    }
}

fn to_json<T: Serialize>(answer: Result<T, Unanswered>) -> Result<Value, Unanswered> {
    answer.map(|answer| json!(answer))
}

fn imported(method: &str, example: &Value) -> (Value, Result<bool, Unanswered>) {
    let (importers, sent) = answering(json!({ "Ok": example["answer"] }));
    let ask = &example["ask"];
    let answer = match method {
        "discover" => importers
            .discover(IMPORTER)
            .map(|servers| json!({ "servers": servers })),
        "connect" => to_json(importers.connect(IMPORTER, &read(ask))),
        "survey" => to_json(importers.survey(IMPORTER, &read(ask))),
        "titles" => to_json(importers.titles(IMPORTER, &read(ask))),
        "states" => to_json(importers.states(IMPORTER, &read(ask))),
        "plays" => to_json(importers.plays(IMPORTER, &read(ask))),
        "unlock" => to_json(importers.unlock(IMPORTER, &read(ask))),
        "forget" => to_json(importers.forget(IMPORTER, &read(ask))),
        other => panic!("the core calls no importer method {other}"),
    };
    let read_as_stated = answer.map(|answer| covers(&answer, &example["answer"]));
    (sent_once(&sent).1, read_as_stated)
}

fn embedder(answer: &Value) -> (Point, Sent) {
    let sent: Sent = Arc::default();
    let seen = sent.clone();
    let answer = answer.clone();
    let point = Point::stub("embedder", move |method, body| {
        seen.lock()
            .unwrap()
            .push((method.to_string(), body.clone()));
        Some(answer.clone())
    });
    (point, sent)
}

fn embedded(method: &str, example: &Value) -> ((String, Value), bool) {
    let (point, sent) = embedder(&example["answer"]);
    let (ask, answer) = (ask_of(example), &example["answer"]);
    let read_as_stated = match method {
        "embed" => {
            embeddings::embed(&point, &read::<String>(&ask["text"])) == read::<Vec<f32>>(answer)
        }
        "embed_batch" => {
            embeddings::embed_batch(&point, &read::<Vec<String>>(&ask["texts"]))
                == read::<Vec<Vec<f32>>>(answer)
        }
        "meta" => embeddings::meta(&point) == read::<Meta>(answer),
        other => panic!("the core calls no embedder method {other}"),
    };
    (sent_once(&sent), read_as_stated)
}

#[test]
fn every_importer_example_asks_what_the_core_sends_and_answers_what_it_reads() {
    let examples = examples("importer");
    let asks: Vec<Value> = examples
        .iter()
        .map(|(_, example)| example["ask"].clone())
        .collect();

    let (sent, read_as_stated): (Vec<Value>, Vec<Result<bool, Unanswered>>) = examples
        .iter()
        .map(|(method, example)| imported(method, example))
        .unzip();

    assert_eq!(sent, asks);
    assert_eq!(read_as_stated, vec![Ok(true); examples.len()]);
}

#[test]
fn every_importer_method_is_one_the_core_calls_within_the_seconds_the_contract_gives_it() {
    let core: BTreeMap<String, Option<u64>> = [
        DISCOVER, CONNECT, SURVEY, TITLES, STATES, PLAYS, UNLOCK, FORGET,
    ]
    .iter()
    .map(|method| {
        (
            method.name.to_string(),
            Some(u64::from(method.allowance.seconds)),
        )
    })
    .collect();

    let stated: BTreeMap<String, Option<u64>> = methods("importer")
        .into_iter()
        .map(|(method, stated)| (method, stated["limits"]["seconds"].as_u64()))
        .collect();

    assert_eq!(stated, core);
}

#[test]
fn every_embedder_example_asks_what_the_core_sends_and_answers_what_it_reads() {
    let examples = examples("embedder");
    let asks: Vec<(String, Value)> = examples
        .iter()
        .map(|(method, example)| (method.clone(), ask_of(example)))
        .collect();

    let (sent, read_as_stated): (Vec<(String, Value)>, Vec<bool>) = examples
        .iter()
        .map(|(method, example)| embedded(method, example))
        .unzip();

    assert_eq!(sent, asks);
    assert_eq!(read_as_stated, vec![true; examples.len()]);
}

#[test]
fn every_network_example_reads_as_the_offers_the_core_keeps() {
    let answers: Vec<Value> = examples("network")
        .into_iter()
        .map(|(_, example)| example["answer"].clone())
        .collect();

    let read_as_stated: Vec<bool> = answers
        .iter()
        .map(|answer| covers(&rewritten::<Vec<NetworkOffer>>(answer), answer))
        .collect();

    assert_eq!(read_as_stated, vec![true; answers.len()]);
}

#[test]
fn every_network_policy_decision_is_what_the_core_writes_and_reads() {
    let decisions: Vec<Value> = examples("network-policy")
        .into_iter()
        .filter(|(method, _)| method == "decide")
        .map(|(_, example)| example)
        .collect();

    let (written, stated): (Vec<Value>, Vec<Value>) = decisions
        .iter()
        .flat_map(|example| {
            let ask = example
                .get("ask")
                .map(|ask| (rewritten::<PolicyAsk>(ask), ask.clone()));
            let verdict = (
                rewritten::<PolicyVerdict>(&example["answer"]),
                example["answer"].clone(),
            );
            ask.into_iter().chain([verdict])
        })
        .unzip();

    assert_eq!(written, stated);
}
