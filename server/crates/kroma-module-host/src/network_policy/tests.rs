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
