use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::Arc;

use anyhow::{anyhow, Result};

use super::{Disabled, LlmClient, ToolRun};

/// Asks its clients in order until one answers, and starts the next request
/// with the one that did: a job that asks once per account waits for a silent
/// model once.
pub(super) struct Failover {
    clients: Vec<Arc<dyn LlmClient>>,
    answering: AtomicUsize,
}

impl Failover {
    pub(super) fn over(mut clients: Vec<Arc<dyn LlmClient>>) -> Arc<dyn LlmClient> {
        match clients.len() {
            0 => Arc::new(Disabled),
            1 => clients.remove(0),
            _ => Arc::new(Self {
                clients,
                answering: AtomicUsize::new(0),
            }),
        }
    }

    fn first_answer(&self, ask: impl Fn(&dyn LlmClient) -> Result<String>) -> Result<String> {
        let start = self.answering.load(Ordering::Relaxed);
        let mut last = anyhow!("no LLM provider can take this request");
        for turn in 0..self.clients.len() {
            let at = (start + turn) % self.clients.len();
            let client = self.clients[at].as_ref();
            match ask(client) {
                Ok(answer) => {
                    self.answering.store(at, Ordering::Relaxed);
                    return Ok(answer);
                }
                Err(e) => {
                    tracing::warn!(provider = %client.describe(), error = %e, "LLM provider failed; trying next");
                    last = e;
                }
            }
        }
        Err(last)
    }
}

impl LlmClient for Failover {
    fn available(&self) -> bool {
        self.clients.iter().any(|c| c.available())
    }

    fn supports_tools(&self) -> bool {
        self.clients.iter().any(|c| c.supports_tools())
    }

    fn complete(&self, system: &str, user: &str, max_tokens: u32) -> Result<String> {
        self.first_answer(|client| client.complete(system, user, max_tokens))
    }

    fn run_tools(&self, run: &ToolRun<'_>) -> Result<String> {
        self.first_answer(|client| client.run_tools(run))
    }

    fn describe(&self) -> String {
        let chain: Vec<String> = self.clients.iter().map(|c| c.describe()).collect();
        format!("failover[{}]", chain.join(" → "))
    }
}

#[cfg(test)]
mod tests {
    use std::sync::Mutex;

    use super::*;

    struct Scripted {
        name: &'static str,
        answers: Mutex<Vec<bool>>,
        asked: Arc<Mutex<Vec<&'static str>>>,
    }

    impl LlmClient for Scripted {
        fn available(&self) -> bool {
            true
        }
        fn complete(&self, _: &str, _: &str, _: u32) -> Result<String> {
            self.asked.lock().unwrap().push(self.name);
            match self.answers.lock().unwrap().remove(0) {
                true => Ok(self.name.to_string()),
                false => Err(anyhow!("{} is down", self.name)),
            }
        }
        fn describe(&self) -> String {
            self.name.to_string()
        }
    }

    fn chain(scripts: &[(&'static str, &[bool])]) -> (Arc<dyn LlmClient>, Asked) {
        let asked = Asked::default();
        let clients = scripts.iter().map(|(name, answers)| {
            Arc::new(Scripted {
                name,
                answers: Mutex::new(answers.to_vec()),
                asked: Arc::clone(&asked.0),
            }) as Arc<dyn LlmClient>
        });
        (Failover::over(clients.collect()), asked)
    }

    #[derive(Default)]
    struct Asked(Arc<Mutex<Vec<&'static str>>>);

    impl Asked {
        fn names(&self) -> Vec<&'static str> {
            self.0.lock().unwrap().clone()
        }
    }

    fn ask(llm: &dyn LlmClient) -> Result<String> {
        llm.complete("SYS", "ping", 16)
    }

    #[test]
    fn a_model_that_answers_leaves_its_spare_alone() {
        let (llm, asked) = chain(&[("main", &[true, true]), ("spare", &[])]);

        let replies = [ask(&*llm).unwrap(), ask(&*llm).unwrap()];

        assert_eq!(replies, ["main", "main"]);
        assert_eq!(asked.names(), ["main", "main"]);
    }

    #[test]
    fn the_spare_that_answered_is_asked_first_from_then_on() {
        let (llm, asked) = chain(&[("main", &[false]), ("spare", &[true, true])]);

        let replies = [ask(&*llm).unwrap(), ask(&*llm).unwrap()];

        assert_eq!(replies, ["spare", "spare"]);
        assert_eq!(asked.names(), ["main", "spare", "spare"]);
    }

    #[test]
    fn a_spare_that_stops_in_its_turn_hands_back_to_the_main_model() {
        let (llm, asked) = chain(&[("main", &[false, true]), ("spare", &[true, false])]);

        let replies = [ask(&*llm).unwrap(), ask(&*llm).unwrap()];

        assert_eq!(replies, ["spare", "main"]);
        assert_eq!(asked.names(), ["main", "spare", "spare", "main"]);
    }

    #[test]
    fn a_request_nobody_answers_fails_with_the_last_reason() {
        let (llm, asked) = chain(&[("main", &[false]), ("spare", &[false])]);

        let refused = ask(&*llm).unwrap_err();

        assert_eq!(refused.to_string(), "spare is down");
        assert_eq!(asked.names(), ["main", "spare"]);
    }

    #[test]
    fn a_chain_names_its_models_in_order_and_one_model_is_no_chain() {
        let (two, _) = chain(&[("main", &[]), ("spare", &[])]);
        let (one, _) = chain(&[("main", &[])]);
        let (none, _) = chain(&[]);

        assert_eq!(two.describe(), "failover[main → spare]");
        assert_eq!(one.describe(), "main");
        assert!(two.available());
        assert!(!two.supports_tools());
        assert!(!none.available());
    }
}
