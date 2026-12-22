use serde_json::Value;

const MAX_REASON_CHARS: usize = 300;

/// What the provider behind OpenRouter answered, from the `metadata` of the
/// error it relays (docs/reference/llm-providers.md). `None` when it names
/// neither the provider nor its reason.
pub(super) fn provider_reason(error: &Value) -> Option<String> {
    let metadata = error.get("metadata")?;
    let said = one_line(&metadata["raw"]).or_else(|| one_line(&metadata["provider_code"]));
    let named: Vec<String> = one_line(&metadata["provider_name"])
        .into_iter()
        .chain(said)
        .collect();
    (!named.is_empty()).then(|| named.join(": "))
}

fn one_line(value: &Value) -> Option<String> {
    let text = match value {
        Value::Null => return None,
        Value::String(text) => text.clone(),
        other => other.to_string(),
    };
    let line = text.split_whitespace().collect::<Vec<_>>().join(" ");
    (!line.is_empty()).then(|| line.chars().take(MAX_REASON_CHARS).collect())
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    fn relayed(metadata: Value) -> Value {
        json!({ "code": 400, "message": "Provider returned error", "metadata": metadata })
    }

    #[test]
    fn a_relayed_error_names_the_provider_and_what_it_said() {
        let error = relayed(json!({ "provider_name": "Nvidia", "raw": "model not found" }));

        assert_eq!(
            provider_reason(&error).as_deref(),
            Some("Nvidia: model not found")
        );
    }

    #[test]
    fn a_payload_that_is_an_object_is_told_as_its_json() {
        let error = relayed(json!({ "raw": { "detail": "retired" } }));

        assert_eq!(
            provider_reason(&error).as_deref(),
            Some(r#"{"detail":"retired"}"#)
        );
    }

    #[test]
    fn a_missing_or_blank_payload_falls_back_to_the_provider_code() {
        let blank = relayed(json!({ "raw": " ", "provider_code": "rate_limited" }));
        let missing = relayed(json!({ "raw": null, "provider_code": "rate_limited" }));

        assert_eq!(provider_reason(&blank).as_deref(), Some("rate_limited"));
        assert_eq!(provider_reason(&missing).as_deref(), Some("rate_limited"));
    }

    #[test]
    fn a_long_payload_is_kept_on_one_line_and_cut() {
        let error = relayed(json!({ "raw": format!("bad\n  {}", "é".repeat(400)) }));

        let reason = provider_reason(&error).unwrap();

        assert!(reason.starts_with("bad éé"), "{reason}");
        assert_eq!(reason.chars().count(), 300);
    }

    #[test]
    fn an_error_without_a_word_from_the_provider_has_no_reason() {
        assert_eq!(provider_reason(&json!({ "message": "bad key" })), None);
        assert_eq!(provider_reason(&relayed(json!({}))), None);
        assert_eq!(provider_reason(&json!("bad key")), None);
    }
}
