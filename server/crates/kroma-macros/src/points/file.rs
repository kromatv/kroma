use serde_json::{Map, Value};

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

pub(super) type Object<'a> = &'a Map<String, Value>;

pub(super) fn parse(json: &str) -> Result<Contract, String> {
    let file: Value = serde_json::from_str(json).map_err(|e| format!("not JSON: {e}"))?;
    let root = object(&file, "the file")?;
    known(root, "the file", &["$schema", "definer", "points", "types"])?;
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

fn point(name: &str, body: &Value) -> Result<Point, String> {
    let at = format!("point `{name}`");
    let body = object(body, &at)?;
    known(
        body,
        &at,
        &["version", "revision", "answers", "doc", "methods"],
    )?;
    let methods = entries(body, "methods")
        .map_err(|e| format!("{at}: {e}"))?
        .into_iter()
        .map(|(method_name, method_body)| method(&at, method_name, method_body))
        .collect::<Result<Vec<_>, _>>()?;
    Ok(Point {
        name: name.to_owned(),
        version: number(body, "version", &at)?,
        revision: number(body, "revision", &at)?,
        answers: answers(&string(body, "answers", &at)?, &at)?,
        doc: optional_string(body, "doc", &at)?,
        methods,
    })
}

fn answers(word: &str, at: &str) -> Result<Answers, String> {
    match word {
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
    let body = object(body, &at)?;
    let keys = [
        "ask", "answer", "envelope", "optional", "limits", "doc", "examples",
    ];
    known(body, &at, &keys)?;
    let limits = body.get("limits").map(|l| object(l, &at)).transpose()?;
    if let Some(limits) = limits {
        known(limits, &format!("{at}, limits"), &["askBytes", "seconds"])?;
    }
    let limit = |key| limits.map_or(Ok(None), |l| optional_number(l, key, &at));
    Ok(MethodDef {
        name: name.to_owned(),
        ask: optional_string(body, "ask", &at)?
            .map(|e| expr(&e, &at))
            .transpose()?,
        answer: expr(&string(body, "answer", &at)?, &at)?,
        envelope: envelope(optional_string(body, "envelope", &at)?.as_deref(), &at)?,
        optional: flag(body, "optional", &at)?,
        ask_bytes: limit("askBytes")?,
        seconds: limit("seconds")?,
        doc: optional_string(body, "doc", &at)?,
        examples: examples(body, &at)?,
    })
}

fn envelope(word: Option<&str>, at: &str) -> Result<Envelope, String> {
    match word {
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
            let example = object(example, at)?;
            known(example, &format!("{at}, an example"), &["ask", "answer"])?;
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

pub(super) fn object<'a>(value: &'a Value, at: &str) -> Result<Object<'a>, String> {
    value
        .as_object()
        .ok_or_else(|| format!("{at} is not an object"))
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
