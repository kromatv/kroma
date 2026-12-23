use anyhow::{anyhow, Result};
use serde_json::{json, Value};

use crate::infra::llm::tools::ToolCall;

pub(super) fn asked_in(message: &Value) -> Result<Vec<ToolCall>> {
    let calls = message.get("tool_calls").and_then(Value::as_array);
    calls.into_iter().flatten().map(read).collect()
}

pub(super) fn echoed(message: &Value) -> Value {
    let mut echo = message.clone();
    let calls = echo.get_mut("tool_calls").and_then(Value::as_array_mut);
    let functions = calls
        .into_iter()
        .flatten()
        .filter_map(|call| call.get_mut("function")?.as_object_mut());
    for function in functions {
        if object_in(function.get("arguments")).is_none() {
            function.insert("arguments".into(), json!("{}"));
        }
    }
    echo
}

fn read(call: &Value) -> Result<ToolCall> {
    let function = call
        .get("function")
        .ok_or_else(|| anyhow!("OpenAI tool_call missing function"))?;
    Ok(ToolCall {
        id: text_at(call, "id"),
        name: text_at(function, "name"),
        args: object_in(function.get("arguments")).unwrap_or_else(|| json!({})),
    })
}

fn text_at(value: &Value, key: &str) -> String {
    let text = value.get(key).and_then(Value::as_str);
    text.unwrap_or_default().to_string()
}

fn object_in(arguments: Option<&Value>) -> Option<Value> {
    let parsed = match arguments? {
        Value::String(text) => serde_json::from_str(text).ok()?,
        other => other.clone(),
    };
    parsed.is_object().then_some(parsed)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn message(arguments: &Value) -> Value {
        json!({ "role": "assistant", "content": null, "tool_calls": [
            { "id": "c1", "function": { "name": "find_titles", "arguments": arguments } }
        ] })
    }

    #[test]
    fn arguments_that_are_no_json_object_read_and_go_back_as_an_empty_one() {
        let unreadable = [
            json!("{\"genre\": \"Drama\""),
            json!(""),
            json!("[\"Drama\"]"),
            json!(null),
            json!(7),
        ];
        for arguments in unreadable {
            let message = message(&arguments);

            let calls = asked_in(&message).unwrap();

            let sent_back = &echoed(&message)["tool_calls"][0]["function"];
            assert_eq!(calls[0].args, json!({}), "{arguments}");
            assert_eq!(sent_back["arguments"], "{}", "{arguments}");
            assert_eq!(sent_back["name"], "find_titles");
        }
    }

    #[test]
    fn arguments_that_read_go_back_as_the_server_wrote_them() {
        for arguments in [json!("{ \"genre\":\"Drama\" }"), json!({ "genre": "Drama" })] {
            let message = message(&arguments);

            let calls = asked_in(&message).unwrap();

            assert_eq!(calls[0].args, json!({ "genre": "Drama" }));
            assert_eq!(echoed(&message), message);
        }
    }

    #[test]
    fn a_message_that_calls_nothing_goes_back_as_it_came() {
        let message = json!({ "role": "assistant", "content": "done" });

        let calls = asked_in(&message).unwrap();

        assert!(calls.is_empty());
        assert_eq!(echoed(&message), message);
    }

    #[test]
    fn a_call_without_a_function_is_an_error() {
        let message = json!({ "tool_calls": [{ "id": "c1" }] });

        let refused = asked_in(&message).unwrap_err();

        assert_eq!(refused.to_string(), "OpenAI tool_call missing function");
    }

    #[test]
    fn a_function_that_is_no_object_goes_back_untouched() {
        let message = json!({ "tool_calls": [{ "id": "c1", "function": "find_titles" }] });

        assert_eq!(echoed(&message), message);
    }
}
