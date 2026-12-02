use super::json::{Map, Value};

use super::expr::Expr;
use super::shapes::{self, TypeDef};

pub(super) struct Contract {
    pub(super) definer: String,
    pub(super) points: Vec<Point>,
    pub(super) types: Vec<TypeDef>,
}

pub(super) struct Point {
    pub(super) name: String,
    pub(super) version: u64,
    pub(super) revision: u64,
    pub(super) answers: Answers,
    pub(super) doc: Option<String>,
    pub(super) methods: Vec<MethodDef>,
}

#[derive(Clone, Copy, PartialEq, Eq)]
pub(super) enum Answers {
    One,
    Named,
    Every,
}

pub(super) struct MethodDef {
    pub(super) name: String,
    pub(super) ask: Option<Expr>,
    pub(super) answer: Expr,
    pub(super) envelope: Envelope,
    pub(super) optional: bool,
    pub(super) ask_bytes: Option<u64>,
    pub(super) seconds: Option<u64>,
    pub(super) doc: Option<String>,
    pub(super) examples: Vec<Example>,
}

#[derive(Clone, Copy, PartialEq, Eq)]
pub(super) enum Envelope {
    Result,
    Bare,
    Bytes,
}

pub(super) struct Example {
    pub(super) ask: Option<String>,
    pub(super) answer: Option<String>,
}

pub(super) type Object<'a> = &'a Map;

pub(super) fn parse(json: &str) -> Result<Contract, String> {
    let file: Value = serde_json::from_str(json).map_err(|e| format!("not JSON: {e}"))?;
    let root = keyed(
        &file,
        "the file",
        &["$schema", "definer", "points", "slots", "types"],
    )?;
    let points = entries(root, "points")?
        .into_iter()
        .map(|(name, body)| point(name, body))
        .collect::<Result<Vec<_>, _>>()?;
    let types = entries(root, "types")?
        .into_iter()
        .map(|(name, body)| shapes::type_def(name, body))
        .collect::<Result<Vec<_>, _>>()?;
    Ok(Contract {
        definer: string(root, "definer", "the file")?,
        points,
        types,
    })
}

const POINT_KEYS: [&str; 5] = ["version", "revision", "answers", "doc", "methods"];
const METHOD_KEYS: [&str; 7] = [
    "ask", "answer", "envelope", "optional", "limits", "doc", "examples",
];

fn point(name: &str, body: &Value) -> Result<Point, String> {
    let at = format!("point `{name}`");
    let body = keyed(body, &at, &POINT_KEYS)?;
    let methods = methods(body, &at)?;
    Ok(Point {
        name: name.to_owned(),
        version: number(body, "version", &at)?,
        revision: number(body, "revision", &at)?,
        answers: answers(body, &at)?,
        doc: optional_string(body, "doc", &at)?,
        methods,
    })
}

fn methods(body: Object, at: &str) -> Result<Vec<MethodDef>, String> {
    entries(body, "methods")
        .map_err(|e| format!("{at}: {e}"))?
        .into_iter()
        .map(|(name, body)| method(at, name, body))
        .collect()
}

fn answers(body: Object, at: &str) -> Result<Answers, String> {
    match string(body, "answers", at)?.as_str() {
        "one" => Ok(Answers::One),
        "named" => Ok(Answers::Named),
        "every" => Ok(Answers::Every),
        other => Err(format!(
            "{at}: `answers` is one, named or every, not `{other}`"
        )),
    }
}

fn method(point: &str, name: &str, body: &Value) -> Result<MethodDef, String> {
    let at = format!("{point}, method `{name}`");
    let body = keyed(body, &at, &METHOD_KEYS)?;
    let (ask_bytes, seconds) = limits(body, &at)?;
    let (ask, answer) = exchange(body, &at)?;
    Ok(MethodDef {
        name: name.to_owned(),
        ask,
        answer,
        envelope: envelope(body, &at)?,
        optional: flag(body, "optional", &at)?,
        ask_bytes,
        seconds,
        doc: optional_string(body, "doc", &at)?,
        examples: examples(body, &at)?,
    })
}

fn exchange(body: Object, at: &str) -> Result<(Option<Expr>, Expr), String> {
    let ask = optional_string(body, "ask", at)?
        .map(|text| expr(&text, at))
        .transpose()?;
    Ok((ask, typed(body, "answer", at)?))
}

fn limits(body: Object, at: &str) -> Result<(Option<u64>, Option<u64>), String> {
    let Some(limits) = body.get("limits") else {
        return Ok((None, None));
    };
    let limits = keyed(limits, &format!("{at}, limits"), &["askBytes", "seconds"])?;
    Ok((
        optional_number(limits, "askBytes", at)?,
        optional_number(limits, "seconds", at)?,
    ))
}

fn envelope(body: Object, at: &str) -> Result<Envelope, String> {
    match optional_string(body, "envelope", at)?.as_deref() {
        None | Some("result") => Ok(Envelope::Result),
        Some("bare") => Ok(Envelope::Bare),
        Some("bytes") => Ok(Envelope::Bytes),
        Some(other) => Err(format!(
            "{at}: `envelope` is result, bare or bytes, not `{other}`"
        )),
    }
}

fn examples(body: Object, at: &str) -> Result<Vec<Example>, String> {
    let Some(list) = body.get("examples") else {
        return Ok(Vec::new());
    };
    let list = list
        .as_array()
        .ok_or_else(|| format!("{at}: `examples` is a list"))?;
    list.iter()
        .map(|example| {
            let example = keyed(example, &format!("{at}, an example"), &["ask", "answer"])?;
            let text = |key| example.get(key).map(Value::to_string);
            Ok(Example {
                ask: text("ask"),
                answer: text("answer"),
            })
        })
        .collect()
}

pub(super) fn expr(text: &str, at: &str) -> Result<Expr, String> {
    Expr::parse(text).map_err(|e| format!("{at}: {e}"))
}

pub(super) fn typed(body: Object, key: &str, at: &str) -> Result<Expr, String> {
    expr(&string(body, key, at)?, at)
}

pub(super) fn object<'a>(value: &'a Value, at: &str) -> Result<Object<'a>, String> {
    value
        .as_object()
        .ok_or_else(|| format!("{at} is not an object"))
}

pub(super) fn keyed<'a>(value: &'a Value, at: &str, keys: &[&str]) -> Result<Object<'a>, String> {
    let body = object(value, at)?;
    known(body, at, keys).map(|()| body)
}

pub(super) fn known(body: Object, at: &str, keys: &[&str]) -> Result<(), String> {
    match body.keys().find(|key| !keys.contains(&key.as_str())) {
        Some(key) => Err(format!("{at}: unknown key `{key}`")),
        None => Ok(()),
    }
}

pub(super) fn entries<'a>(
    body: Object<'a>,
    key: &str,
) -> Result<Vec<(&'a str, &'a Value)>, String> {
    let Some(value) = body.get(key) else {
        return Ok(Vec::new());
    };
    let map = object(value, &format!("`{key}`"))?;
    Ok(map
        .iter()
        .map(|(name, body)| (name.as_str(), body))
        .collect())
}

pub(super) fn string(body: Object, key: &str, at: &str) -> Result<String, String> {
    optional_string(body, key, at)?.ok_or_else(|| format!("{at}: `{key}` is missing"))
}

pub(super) fn optional_string(body: Object, key: &str, at: &str) -> Result<Option<String>, String> {
    match body.get(key) {
        None => Ok(None),
        Some(Value::String(text)) => Ok(Some(text.clone())),
        Some(_) => Err(format!("{at}: `{key}` is not a string")),
    }
}

pub(super) fn flag(body: Object, key: &str, at: &str) -> Result<bool, String> {
    match body.get(key) {
        None => Ok(false),
        Some(Value::Bool(set)) => Ok(*set),
        Some(_) => Err(format!("{at}: `{key}` is not true or false")),
    }
}

fn number(body: Object, key: &str, at: &str) -> Result<u64, String> {
    optional_number(body, key, at)?.ok_or_else(|| format!("{at}: `{key}` is missing"))
}

fn optional_number(body: Object, key: &str, at: &str) -> Result<Option<u64>, String> {
    match body.get(key) {
        None => Ok(None),
        Some(value) => value
            .as_u64()
            .map(Some)
            .ok_or_else(|| format!("{at}: `{key}` is not a whole number")),
    }
}
