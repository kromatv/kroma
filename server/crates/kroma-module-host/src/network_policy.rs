//! The core's network policy, as the module host callback reaches it.

use std::sync::Arc;

use kroma_module_wire::{NetworkAnswer, NetworkAsk, NetworkFlow, NetworkSeal};

/// Rules a module's outbound call and files the flows a module reports.
/// `caller` is always the module the callback's token names, never what the
/// module claims. Both may block, so the callback runs them off the runtime.
pub trait NetworkPolicy: Send + Sync {
    fn decide(&self, caller: &str, ask: &NetworkAsk) -> NetworkAnswer;
    fn record_flows(&self, caller: &str, flows: Vec<NetworkFlow>);

    /// Whether a module that must never go direct can leave right now.
    fn seal(&self) -> NetworkSeal {
        NetworkSeal::None
    }

    /// The port a `setting:<key>` names for a module's `net.listen`.
    fn setting_port(&self, _key: &str) -> Option<u16> {
        None
    }
}

/// The policy the supervisor hands each module's network callback to.
#[derive(Clone)]
pub struct NetworkPolicyOf(pub Arc<dyn NetworkPolicy>);

#[cfg(test)]
mod tests {
    use super::*;

    struct NoRules;

    impl NetworkPolicy for NoRules {
        fn decide(&self, _caller: &str, _ask: &NetworkAsk) -> NetworkAnswer {
            unimplemented!("not asked")
        }

        fn record_flows(&self, _caller: &str, _flows: Vec<NetworkFlow>) {}
    }

    #[test]
    fn a_policy_that_seals_nothing_and_names_no_port_says_so() {
        let policy = NetworkPolicyOf(Arc::new(NoRules));

        assert_eq!(policy.0.seal(), NetworkSeal::None);
        assert_eq!(policy.0.setting_port("listenPort"), None);
    }
}
