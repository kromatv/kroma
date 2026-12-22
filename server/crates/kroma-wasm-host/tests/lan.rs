mod support;

use std::sync::Arc;
use std::time::Duration;

use kroma_wasm_host::{Lan, Reply, Service};
use support::{probe, sandboxed, text, with_lan};

const ROUTER: &str = "192.168.1.1";
const TARGET: &str = "upnp:rootdevice";

struct OneRouter;

impl Lan for OneRouter {
    fn announce(&self, _service: Service) -> Result<u64, String> {
        Err("nothing to announce".into())
    }

    fn withdraw(&self, _announcement: u64) {}

    fn search(&self, _target: &str, _wait: Duration) -> Result<Vec<Reply>, String> {
        Ok(Vec::new())
    }

    fn heard(&self, target: &str) -> Result<Vec<Reply>, String> {
        if target != TARGET {
            return Err(format!("{target} is not one plain word"));
        }
        Ok(vec![Reply {
            source: ROUTER.into(),
            headers: Vec::new(),
        }])
    }

    fn addresses(&self) -> Vec<String> {
        Vec::new()
    }
}

#[test]
fn a_component_hears_what_the_host_heard_for_its_target() {
    let mut module = with_lan(Arc::new(OneRouter));

    let response = probe(&mut module, "/lan/heard", TARGET);

    assert_eq!((response.status, text(&response).as_str()), (200, ROUTER));
}

#[test]
fn what_the_host_refuses_to_hear_reaches_the_component_as_its_reason() {
    let mut module = with_lan(Arc::new(OneRouter));

    let response = probe(&mut module, "/lan/heard", "two words");

    assert_eq!(text(&response), "two words is not one plain word");
}

#[test]
fn a_component_with_no_local_network_hears_nothing() {
    let response = probe(&mut sandboxed(), "/lan/heard", TARGET);

    assert_ne!(response.status, 200);
}
