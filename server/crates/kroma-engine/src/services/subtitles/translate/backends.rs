use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::Arc;

use tracing::warn;

use crate::infra::llm::{for_provider, LlmClient};
use crate::services::settings::{self, LlmProvider, Settings};

use super::batch::translate_batch;
use super::{Answer, Cue};

const TRANSLATE_TEMP: f32 = 0.2;

pub(super) struct Backend {
    pub(super) label: String,
    pub(super) client: Arc<dyn LlmClient>,
    pub(super) token_cap: u32,
}

pub(super) fn build_backends(settings: &Settings) -> Vec<Backend> {
    if !settings::llm_enabled(settings) {
        return Vec::new();
    }
    settings::ordered_providers(settings)
        .into_iter()
        .filter_map(|p| {
            let client = for_provider(&LlmProvider {
                temperature: TRANSLATE_TEMP,
                ..p.clone()
            })?;
            let named = Some(p.name.trim()).filter(|name| !name.is_empty());
            let name = named.unwrap_or(&p.provider);
            Some(Backend {
                label: format!("{name} ({})", p.model),
                client,
                token_cap: p.max_tokens.clamp(64, 8192) as u32,
            })
        })
        .collect()
}

/// The providers a subtitle is translated by, in failover order: the one that
/// last worked is asked first.
pub(super) struct Translator<'a> {
    pub(super) backends: Vec<Backend>,
    active: AtomicUsize,
    target_lang: &'a str,
}

impl<'a> Translator<'a> {
    pub(super) fn new(backends: Vec<Backend>, target_lang: &'a str) -> Self {
        Self {
            backends,
            active: AtomicUsize::new(0),
            target_lang,
        }
    }

    pub(super) fn translate(&self, batch: &[Cue]) -> Answer {
        let start = self.active.load(Ordering::Relaxed);
        let mut refused: Option<String> = None;
        for (i, backend) in self.backends.iter().enumerate().skip(start) {
            match translate_batch(backend, batch, self.target_lang) {
                Ok(lines) => {
                    self.active.fetch_max(i, Ordering::Relaxed);
                    return Ok(lines);
                }
                Err(e) => {
                    warn!(backend = %backend.label, "subtitle translate: provider failed: {e}");
                    refused.get_or_insert(e);
                }
            }
        }
        Err(refused.unwrap_or_else(|| "no usable LLM provider".to_string()))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::services::subtitles::translate::test_support::{
        backend, configure, cue, settings_pool, test_pool,
    };

    #[test]
    fn translate_uses_first_backend_when_it_works() {
        let translator = Translator::new(
            vec![
                backend("a", Ok("1. Bonjour\n2. Salut".into())),
                backend("b", Err(())),
            ],
            "French",
        );
        let batch = [cue("t0", "Hello"), cue("t1", "Hi")];
        let out = translator.translate(&batch).unwrap();
        assert_eq!(
            out,
            vec![Some("Bonjour".to_string()), Some("Salut".to_string())]
        );
        assert_eq!(translator.active.load(Ordering::Relaxed), 0); // stayed on the primary
    }

    #[test]
    fn translate_fails_over_and_sticks() {
        let translator = Translator::new(
            vec![
                backend("a", Err(())),
                backend("b", Ok("1. Bonjour\n2. Salut".into())),
            ],
            "French",
        );
        let batch = [cue("t0", "Hello"), cue("t1", "Hi")];
        let out = translator.translate(&batch).unwrap();
        assert_eq!(out[0].as_deref(), Some("Bonjour"));
        assert_eq!(translator.active.load(Ordering::Relaxed), 1); // switched to the working backend
    }

    #[test]
    fn translate_errors_when_all_backends_fail() {
        let translator =
            Translator::new(vec![backend("a", Err(())), backend("b", Err(()))], "French");
        let batch = [cue("t0", "Hello")];
        let err = translator.translate(&batch).unwrap_err();
        assert!(err.contains("LLM request failed"), "unexpected: {err}");
        assert_eq!(translator.active.load(Ordering::Relaxed), 0);
    }

    #[test]
    fn no_backend_is_built_while_the_llm_switch_is_off() {
        let (pool, settings) = settings_pool();
        configure(&settings, &pool, "http://127.0.0.1:9", 256);
        settings.set_patch(
            &pool,
            std::collections::BTreeMap::from([(
                "llmEnabled".to_string(),
                serde_json::json!(false),
            )]),
        );

        let backends = build_backends(&settings);

        assert!(backends.is_empty());
    }

    #[test]
    fn a_provider_is_called_by_its_name_or_else_by_its_kind() {
        let (pool, settings) = settings_pool();
        configure(&settings, &pool, "http://127.0.0.1:9", 256);
        let mut home = settings::llm_providers(&settings).remove(0);
        home.name = " Home ".into();
        let nameless = LlmProvider {
            name: " ".into(),
            ..home.clone()
        };
        settings.update_json(&pool, "llmProviders", |_| serde_json::json!([home, nameless]));

        let labels = build_backends(&settings).into_iter().map(|backend| backend.label);

        assert!(labels.eq(["Home (test-model)", "openai (test-model)"]));
    }

    #[test]
    fn build_backends_is_empty_without_any_provider() {
        let pool = test_pool();
        let s = Settings::load(&pool); // default settings carry no configured provider
        assert!(build_backends(&s).is_empty());
    }
}
