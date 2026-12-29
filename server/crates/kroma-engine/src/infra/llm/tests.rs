use serde_json::{json, Value};

use super::*;
use crate::test_support::recording_server::RecordingServer;
use crate::test_support::FakeLlm;

const NEMOTRON: &str = "nvidia/nemotron-3-ultra-550b-a55b:free";

struct NoTools;

impl ToolBox for NoTools {
    fn defs(&self) -> Vec<ToolDef> {
        Vec::new()
    }
    fn call(&self, _name: &str, _args: &serde_json::Value) -> anyhow::Result<String> {
        anyhow::bail!("no tool")
    }
}

const PING: ToolRun<'static> = ToolRun {
    system: "SYS",
    user: "ping",
    tools: &[],
    toolbox: &NoTools,
    max_tokens: 16,
    max_steps: 2,
};

fn provider(kind: &str, base: &str, model: &str) -> LlmProvider {
    serde_json::from_value(json!({
        "id": "p0", "provider": kind, "baseUrl": base, "model": model, "apiKey": "k",
    }))
    .unwrap()
}

fn listing(ids: &[&str]) -> (u16, Value) {
    let models: Vec<Value> = ids.iter().map(|id| json!({ "id": id })).collect();
    (200, json!({ "data": models }))
}

fn down() -> (u16, Value) {
    let error = json!({ "code": 502, "message": "Provider returned error" });
    (502, json!({ "error": error }))
}

fn answered_by(model: &str) -> (u16, Value) {
    (
        200,
        json!({ "choices": [{ "message": { "content": model } }] }),
    )
}

fn openrouter(free: &'static [&'static str], silent: &'static [&'static str]) -> FakeLlm {
    FakeLlm::routed(move |body| match body["model"].as_str() {
        None => listing(free),
        Some(model) if silent.contains(&model) => down(),
        Some(model) => answered_by(model),
    })
}

fn models_asked(llm: &FakeLlm) -> Vec<String> {
    let sent = llm.requests();
    sent.iter()
        .map(|body| body["model"].as_str().unwrap_or("the list").to_string())
        .collect()
}

#[test]
fn the_spare_the_owner_chose_answers_when_the_model_does_not() {
    let llm = openrouter(&[], &["paid/main"]);
    let chosen = LlmProvider {
        spare_model: " paid/spare ".into(),
        ..provider("openrouter", llm.base(), "paid/main")
    };

    let reply = for_provider(&chosen).unwrap().complete("SYS", "ping", 16);

    assert_eq!(reply.unwrap(), "paid/spare");
    assert_eq!(models_asked(&llm), ["paid/main", "paid/spare"]);
}

#[test]
fn a_free_model_that_does_not_answer_is_replaced_by_the_free_ones_most_used() {
    let llm = openrouter(
        &[
            "nvidia/nemotron-3.5-super-vl:free",
            "recursive/flint-v1.1:free",
            "~recursive/flint-latest:free",
            "z-ai/glm-5.3:free",
            "google/gemma-4-31b-it:free",
        ],
        &[NEMOTRON, "recursive/flint-v1.1:free"],
    );
    let client = for_provider(&provider("openrouter", llm.base(), NEMOTRON)).unwrap();

    let replies = [
        client.complete("SYS", "ping", 16).unwrap(),
        client.run_tools(&PING).unwrap(),
    ];

    assert_eq!(replies, ["z-ai/glm-5.3:free", "z-ai/glm-5.3:free"]);
    assert_eq!(
        models_asked(&llm),
        [
            NEMOTRON,
            "the list",
            "recursive/flint-v1.1:free",
            "z-ai/glm-5.3:free",
            "z-ai/glm-5.3:free",
        ]
    );
}

#[test]
fn a_free_model_that_always_reasons_is_asked_last_where_reasoning_is_off() {
    for (reasoning, first) in [
        (false, "particle-ai/particle-1:free"),
        (true, "z-ai/glm-5.3:free"),
    ] {
        let llm = FakeLlm::routed(|body| match body["model"].as_str() {
            None => (
                200,
                json!({ "data": [
                    { "id": "z-ai/glm-5.3:free", "reasoning": { "mandatory": true } },
                    { "id": "particle-ai/particle-1:free", "reasoning": { "mandatory": false } },
                ] }),
            ),
            Some(NEMOTRON) => down(),
            Some(model) => answered_by(model),
        });
        let main = LlmProvider {
            reasoning,
            ..provider("openrouter", llm.base(), NEMOTRON)
        };

        let reply = for_provider(&main).unwrap().complete("SYS", "ping", 16);

        assert_eq!(reply.unwrap(), first);
    }
}

#[test]
fn only_free_models_are_asked_for_and_a_paid_one_in_the_list_is_left_out() {
    let server = RecordingServer::replying(
        200,
        r#"{"data":[{"id":"paid/model"},{"id":"openrouter/free"}]}"#,
    );
    let client = for_provider(&provider("openrouter", server.base(), "openrouter/free")).unwrap();

    let refused = client.complete("SYS", "ping", 16).unwrap_err();

    let sent = server.requests();
    assert_eq!(
        refused.to_string(),
        "OpenRouter lists no free model to use in the place of openrouter/free"
    );
    assert_eq!(sent.len(), 2);
    assert_eq!(
        sent[1].target,
        "/models?max_price=0&supported_parameters=tools,response_format&sort=top-weekly"
    );
}

#[test]
fn a_paid_model_or_another_kind_of_provider_gets_no_spare_the_owner_did_not_choose() {
    for (kind, model) in [("openrouter", "paid/main"), ("openai", "local:free")] {
        let llm = FakeLlm::routed(|_| down());
        let client = for_provider(&provider(kind, llm.base(), model)).unwrap();

        let refused = client.complete("SYS", "ping", 16);

        assert!(refused.is_err());
        assert_eq!(models_asked(&llm), [model]);
    }
}

#[test]
fn a_spare_that_is_the_model_itself_is_not_asked_a_second_time() {
    let llm = FakeLlm::routed(|_| down());
    let same = LlmProvider {
        spare_model: NEMOTRON.into(),
        ..provider("openrouter", llm.base(), NEMOTRON)
    };

    let refused = for_provider(&same).unwrap().complete("SYS", "ping", 16);

    assert!(refused.is_err());
    assert_eq!(models_asked(&llm), [NEMOTRON]);
}

#[test]
fn a_provider_without_a_model_has_no_client_even_with_a_spare() {
    let unfinished = LlmProvider {
        spare_model: "paid/spare".into(),
        ..provider("openrouter", "http://127.0.0.1:9", "")
    };

    assert!(for_provider(&unfinished).is_none());
}

#[test]
fn a_free_model_says_what_stands_behind_it() {
    let client = for_provider(&provider("openrouter", "http://x", NEMOTRON)).unwrap();

    assert!(client.available());
    assert_eq!(
        client.describe(),
        format!(
            "failover[openrouter {NEMOTRON} @ http://x/chat/completions → another free openrouter model]"
        )
    );
}

#[test]
fn a_reply_is_quoted_on_one_line_and_cut_after_five_hundred_letters() {
    assert_eq!(snippet("  hello \n\t world "), "hello world");
    assert_eq!(snippet(&"é".repeat(500)), "é".repeat(500));
    assert_eq!(snippet(&"é".repeat(501)), "é".repeat(500) + "…");
}

#[test]
fn a_server_with_the_assistant_off_answers_nothing_and_says_why() {
    let pool = kroma_db::testing::temp_pool("assistant-off");
    let settings = Settings::load(&pool);
    FakeLlm::always("never asked").configure_settings(&settings, &pool);
    settings.set_patch(&pool, [("llmEnabled".to_string(), json!(false))].into());

    let client = from_settings(&settings);

    assert!(!client.available());
    assert_eq!(client.describe(), "disabled");
    let why = [client.complete("SYS", "ping", 16), client.run_tools(&PING)]
        .map(|reply| reply.unwrap_err().to_string());
    assert!(why[0].contains("no LLM configured"));
    assert!(why[1].contains("does not support tool calling"));
}
