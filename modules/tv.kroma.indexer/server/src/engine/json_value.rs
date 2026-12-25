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

// Definitions are written against Json.NET, which spells a boolean `True`.
pub(super) fn json_scalar_string(v: &Value) -> String {
    match v {
        Value::String(s) => s.clone(),
        Value::Number(n) => n.to_string(),
        Value::Bool(true) => "True".to_string(),
        Value::Bool(false) => "False".to_string(),
        Value::Null => String::new(),
        other => other.to_string(),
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
        assert!(std::ptr::eq(json_get(&v, "").unwrap(), &v));
        assert!(std::ptr::eq(json_get(&v, "$").unwrap(), &v));
    }

    #[test]
    fn a_scalar_is_read_as_json_net_writes_it() {
        use serde_json::json;
        assert_eq!(json_scalar_string(&json!("hi")), "hi");
        assert_eq!(json_scalar_string(&json!(42)), "42");
        assert_eq!(json_scalar_string(&json!(true)), "True");
        assert_eq!(json_scalar_string(&json!(false)), "False");
        assert_eq!(json_scalar_string(&serde_json::Value::Null), "");
        assert_eq!(json_scalar_string(&json!([1, 2])), "[1,2]");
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
