use kroma_http::address::WebTarget;
use kroma_module_wire::{PolicyAsk, PolicyDecision, PolicyVerdict};

use super::super::rules::Action;
use super::super::Network;
use super::{Placed, Skip};

pub(in crate::services::network) struct Call<'a> {
    pub(in crate::services::network) caller: &'a str,
    pub(in crate::services::network) purpose: &'a str,
    pub(in crate::services::network) target: &'a WebTarget,
}

/// What the chain made of a decision: the action, who chose it, and the reason
/// when a middleware blocked it.
pub(in crate::services::network) struct Tightened {
    pub(in crate::services::network) action: Action,
    pub(in crate::services::network) rule: Option<String>,
    pub(in crate::services::network) reason: Option<String>,
}

impl Tightened {
    fn blocked(module: &str, reason: String) -> Self {
        Self {
            action: Action::Block,
            rule: Some(rule_of(module)),
            reason: Some(reason),
        }
    }
}

impl Call<'_> {
    fn asked_after(&self, now: &Tightened) -> PolicyAsk {
        PolicyAsk {
            caller: self.caller.to_string(),
            purpose: self.purpose.to_string(),
            host: self.target.host.clone(),
            port: self.target.port,
            decision: PolicyDecision {
                action: spelled(&now.action),
                rule: now.rule.clone(),
            },
        }
    }
}

impl Network {
    pub(in crate::services::network) fn tightened(
        &self,
        call: &Call<'_>,
        action: Action,
        rule: Option<String>,
    ) -> Tightened {
        let mut now = Tightened {
            action,
            rule,
            reason: None,
        };
        let chain = self.chain().into_iter();
        for placed in chain.filter(|placed| placed.module != call.caller) {
            if now.action == Action::Block {
                break;
            }
            now = self.tightened_by(&placed, call, now);
        }
        now
    }

    fn tightened_by(&self, placed: &Placed, call: &Call<'_>, now: Tightened) -> Tightened {
        let module = &placed.module;
        let ask = call.asked_after(&now);
        match self.middleware.verdict(module, &ask) {
            Some(PolicyVerdict::Keep) => now,
            Some(PolicyVerdict::Block { reason }) => Tightened::blocked(
                module,
                reason.unwrap_or_else(|| format!("blocked by {module}")),
            ),
            Some(PolicyVerdict::Network { .. }) if call.target.is_local() => now,
            Some(PolicyVerdict::Network { network, .. }) => Tightened {
                action: Action::Network(network),
                rule: Some(rule_of(module)),
                ..now
            },
            None => self.unanswered(placed, ask, now),
        }
    }

    fn unanswered(&self, placed: &Placed, ask: PolicyAsk, now: Tightened) -> Tightened {
        let module = &placed.module;
        self.middleware.skipped(Skip {
            at: kroma_primitives::now_ms(),
            module: module.clone(),
            caller: ask.caller,
            purpose: ask.purpose,
            host: ask.host,
            port: ask.port,
            blocked: placed.required,
        });
        if !placed.required {
            return now;
        }
        let reason = format!("the required middleware {module} did not answer in time");
        Tightened::blocked(module, reason)
    }
}

fn rule_of(module: &str) -> String {
    format!("middleware:{module}")
}

fn spelled(action: &Action) -> String {
    match action {
        Action::Direct => "direct".to_string(),
        Action::Block => "block".to_string(),
        Action::Network(name) => name.clone(),
    }
}
