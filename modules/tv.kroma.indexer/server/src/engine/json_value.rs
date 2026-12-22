use serde_json::Value;

// Resolves a dotted JSON path (`$.a.b`, `a`, `a[0].b`) against a value.
pub(super) fn json_get<'a>(value: &'a Value, path: &str) -> Option<&'a Value> {
    let path = path.trim().trim_start_matches('$').trim_start_matches('.');
    path.split('.').try_fold(value, step_into)
}

fn step_into<'a>(value: &'a Value, segment: &str) -> Option<&'a Value> {
    let (key, mut indices) = segment.split_at(segment.find('[').unwrap_or(segment.len()));
    let mut found = if key.is_empty() {
        value
    } else {
        value.get(key)?
    };
    while !indices.is_empty() {
        let (index, rest) = indices.strip_prefix('[')?.split_once(']')?;
        found = found.get(index.parse::<usize>().ok()?)?;
        indices = rest;
    }
    Some(found)
}

pub(super) fn json_scalar_string(v: &Value) -> String {
    match v {
        Value::String(s) => s.clone(),
        Value::Number(n) => n.to_string(),
        Value::Bool(b) => b.to_string(),
        Value::Null => String::new(),
        other => other.to_string(),
    }
}

pub(super) fn json_truthy(v: &Value) -> bool {
    match v {
        Value::Null => false,
        Value::Bool(b) => *b,
        Value::String(s) => !s.is_empty(),
        Value::Number(n) => n.as_f64() != Some(0.0),
        Value::Array(a) => !a.is_empty(),
        Value::Object(o) => !o.is_empty(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn json_get_resolves_paths() {
        let v: serde_json::Value =
            serde_json::from_str(r#"{"a":{"b":[10,20,{"c":"deep"}]}}"#).unwrap();
        assert_eq!(json_get(&v, "$.a.b[0]").unwrap().as_i64(), Some(10));
        assert_eq!(json_get(&v, "a.b[1]").unwrap().as_i64(), Some(20));
        assert_eq!(json_get(&v, "a.b[2].c").unwrap().as_str(), Some("deep"));
        assert!(json_get(&v, "a.x").is_none());
        assert!(json_get(&v, "a.b[9]").is_none());
        // Empty / bare-$ path resolves to the whole value.
        assert!(std::ptr::eq(json_get(&v, "").unwrap(), &v));
        assert!(std::ptr::eq(json_get(&v, "$").unwrap(), &v));
    }

    #[test]
    fn json_scalar_string_and_truthy() {
        use serde_json::json;
        assert_eq!(json_scalar_string(&json!("hi")), "hi");
        assert_eq!(json_scalar_string(&json!(42)), "42");
        assert_eq!(json_scalar_string(&json!(true)), "true");
        assert_eq!(json_scalar_string(&serde_json::Value::Null), "");
        assert_eq!(json_scalar_string(&json!([1, 2])), "[1,2]");

        assert!(!json_truthy(&serde_json::Value::Null));
        assert!(json_truthy(&json!(true)) && !json_truthy(&json!(false)));
        assert!(json_truthy(&json!("x")) && !json_truthy(&json!("")));
        assert!(json_truthy(&json!(5)) && !json_truthy(&json!(0)));
        assert!(json_truthy(&json!([1])) && !json_truthy(&json!([])));
        assert!(json_truthy(&json!({"a":1})) && !json_truthy(&json!({})));
    }

    #[test]
    fn json_get_resolves_a_bare_index_segment() {
        let v: serde_json::Value =
            serde_json::from_str(r#"{"a":{"b":[10,20,{"c":"deep"}]}}"#).unwrap();
        assert_eq!(json_get(&v, "a.b.[1]").unwrap().as_i64(), Some(20));
        assert_eq!(json_get(&v, "a.b.[2].c").unwrap().as_str(), Some("deep"));
        assert!(json_get(&v, "a.b.[9]").is_none());
        assert!(json_get(&v, "a.b[x]").is_none());
    }

    #[test]
    fn json_get_rejects_a_malformed_index_segment_without_panicking() {
        let v: serde_json::Value = serde_json::from_str(r#"{"a":{"b":[10,20]}}"#).unwrap();
        assert!(json_get(&v, "a.b[0]]").is_none());
        assert!(json_get(&v, "a.b[0").is_none());
        assert!(json_get(&v, "a.b]").is_none());
    }
}
