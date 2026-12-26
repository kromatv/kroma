use std::sync::{Arc, OnceLock};

use anyhow::{bail, Result};
use serde_json::Value;

use super::super::failover::Failover;
use super::super::tools::ToolRun;
use super::super::LlmClient;
use super::{ids_of, listed, HttpLlm, Reasoning};
use crate::services::settings::LlmProvider;

const FREE_VARIANT: &str = ":free";
const FREE_ROUTER: &str = "openrouter/free";
const FREE_MODELS: &str = "?max_price=0&supported_parameters=tools,response_format&sort=top-weekly";
const MOST_TRIED: usize = 2;

/// Stands in for a free OpenRouter model that does not answer: the free models
/// most used that week, the ones that always reason last where the owner turned
/// reasoning off. They are looked up the first time one is asked and kept from
/// then on (docs/reference/llm-providers.md).
pub(in crate::infra::llm) struct FreeSpare {
    provider: LlmProvider,
    main: HttpLlm,
    found: OnceLock<Arc<dyn LlmClient>>,
}

impl FreeSpare {
    pub(in crate::infra::llm) fn behind(provider: &LlmProvider) -> Option<Self> {
        let main = HttpLlm::of(provider)?;
        let free = main.provider.id() == "openrouter" && is_free(&main.model);
        free.then(|| Self {
            provider: provider.clone(),
            main,
            found: OnceLock::new(),
        })
    }

    fn found(&self) -> Result<&dyn LlmClient> {
        if let Some(found) = self.found.get() {
            return Ok(found.as_ref());
        }
        let spares = self.look_up()?;
        Ok(self.found.get_or_init(|| spares).as_ref())
    }

    fn look_up(&self) -> Result<Arc<dyn LlmClient>> {
        let main = &self.main;
        let url = main.provider.models_url(&main.base) + FREE_MODELS;
        let mut listed = listed(&url, &main.headers())?;
        if main.reasoning == Reasoning::Off {
            listed.sort_by_key(always_reasons);
        }
        let spares = spares_for(&main.model, &ids_of(&listed));
        if spares.is_empty() {
            bail!(
                "OpenRouter lists no free model to use in the place of {}",
                main.model
            );
        }
        tracing::info!(main = %main.model, spares = ?spares, "LLM model failed; using free spare models");
        let clients = spares
            .iter()
            .filter_map(|id| HttpLlm::of(&self.provider.with_model(id)))
            .map(|client| Arc::new(client) as Arc<dyn LlmClient>);
        Ok(Failover::over(clients.collect()))
    }
}

impl LlmClient for FreeSpare {
    fn available(&self) -> bool {
        true
    }

    fn complete(&self, system: &str, user: &str, max_tokens: u32) -> Result<String> {
        self.found()?.complete(system, user, max_tokens)
    }

    fn supports_tools(&self) -> bool {
        true
    }

    fn run_tools(&self, run: &ToolRun<'_>) -> Result<String> {
        self.found()?.run_tools(run)
    }

    fn describe(&self) -> String {
        "another free openrouter model".to_string()
    }
}

fn is_free(model: &str) -> bool {
    model.ends_with(FREE_VARIANT) || model == FREE_ROUTER
}

fn always_reasons(model: &Value) -> bool {
    model["reasoning"]["mandatory"] == true
}

fn author(model: &str) -> &str {
    let author = model.split_once('/').map_or(model, |(author, _)| author);
    author.trim_start_matches('~')
}

// One author's models often run in the same place, and stop together.
fn spares_for(main: &str, listed: &[String]) -> Vec<String> {
    let mut spares: Vec<String> = Vec::new();
    for id in listed.iter().filter(|id| id.ends_with(FREE_VARIANT)) {
        let known = spares.iter().map(String::as_str).chain([main]);
        if !known.map(author).any(|a| a == author(id)) {
            spares.push(id.clone());
        }
    }
    spares.truncate(MOST_TRIED);
    spares
}
