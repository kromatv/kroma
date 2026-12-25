//! Pluggable LLM client behind KROMA's small-text-model features (auto-named home
//! sections, per-user taste profiles). Backends sit behind the [`LlmClient`] trait;
//! [`http`] speaks any OpenAI-compatible server or the Anthropic Messages API.

use std::sync::Arc;

use kroma_primitives::excerpt;

use crate::services::settings::{LlmProvider, Settings};

mod failover;
mod http;
mod tools;

use failover::Failover;

pub use http::list_models;
pub use tools::{ToolBox, ToolDef, ToolRun};

/// A one-off client from unsaved config, for the admin Test / Load-models probes.
/// `None` when the config can't form a usable client.
pub fn build_http(
    provider: &str,
    base_url: &str,
    model: &str,
    api_key: &str,
    temperature: f32,
    reasoning: bool,
) -> Option<Arc<dyn LlmClient>> {
    http::HttpLlm::from_config(provider, base_url, model, api_key, temperature, reasoning)
        .map(|c| Arc::new(c) as Arc<dyn LlmClient>)
}

pub trait LlmClient: Send + Sync {
    fn available(&self) -> bool;

    // Blocking call; must be made from a blocking context.
    fn complete(&self, system: &str, user: &str, max_tokens: u32) -> anyhow::Result<String>;

    // `false` clients only do [`complete`]; tool-driven features must check this
    // and fall back to a prompt path.
    fn supports_tools(&self) -> bool {
        false
    }

    // Dispatches each requested call through the run's toolbox and feeds results
    // back, up to its `max_steps`, until the model produces a final answer. Blocking.
    fn run_tools(&self, _run: &ToolRun<'_>) -> anyhow::Result<String> {
        anyhow::bail!("this LLM client does not support tool calling")
    }

    fn describe(&self) -> String;
}

/// Never fails: an unconfigured feature yields a [`Disabled`] client, so callers
/// can always call `complete` and check `available()` first. Several configured
/// providers yield a failover chain, default first.
pub fn from_settings(settings: &Settings) -> Arc<dyn LlmClient> {
    if !settings.get_bool("llmEnabled") {
        return Arc::new(Disabled);
    }
    let providers = crate::services::settings::ordered_providers(settings);
    Failover::over(providers.iter().filter_map(for_provider).collect())
}

/// One provider's client, with its spare model behind it for when the main one
/// does not answer: the model the owner chose for that or, behind a free
/// OpenRouter model, other free ones. `None` when the provider names no model.
pub fn for_provider(provider: &LlmProvider) -> Option<Arc<dyn LlmClient>> {
    let main = http::HttpLlm::of(provider)?;
    let mut clients: Vec<Arc<dyn LlmClient>> = vec![Arc::new(main)];
    clients.extend(spare_of(provider));
    Some(Failover::over(clients))
}

fn spare_of(provider: &LlmProvider) -> Option<Arc<dyn LlmClient>> {
    let spare = provider.spare_model.trim();
    if spare.is_empty() {
        return http::FreeSpare::behind(provider).map(|free| Arc::new(free) as Arc<dyn LlmClient>);
    }
    if spare == provider.model.trim() {
        return None;
    }
    let chosen = http::HttpLlm::of(&provider.with_model(spare))?;
    Some(Arc::new(chosen))
}

const SNIPPET_CHARS: usize = 500;

/// How a model's reply begins, on one line, for the log of one that could not
/// be read.
pub(crate) fn snippet(reply: &str) -> String {
    let one_line = reply.split_whitespace().collect::<Vec<_>>().join(" ");
    excerpt(&one_line, SNIPPET_CHARS)
}

/// The client used when no LLM is configured: `available()` is false and
/// `complete()` errors, so dependent features degrade rather than break.
pub struct Disabled;

impl LlmClient for Disabled {
    fn available(&self) -> bool {
        false
    }
    fn complete(&self, _system: &str, _user: &str, _max_tokens: u32) -> anyhow::Result<String> {
        anyhow::bail!("no LLM configured (enable one under Admin → settings)")
    }
    fn describe(&self) -> String {
        "disabled".to_string()
    }
}

#[cfg(test)]
mod tests;
