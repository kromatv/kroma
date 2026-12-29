use std::sync::atomic::AtomicBool;

use kroma::host::HostCtx;
use kroma::testing::{FakeUpstream, StubHost};
use serde_json::json;

use super::street::{CLIENT, DESCRIPTION, Street, fault, gateway_answering, notice, soap};
use super::*;

fn actions(gateway: &FakeUpstream) -> Vec<String> {
    gateway
        .requests()
        .iter()
        .filter_map(|call| call.header("soapaction"))
        .filter_map(|action| {
            action
                .trim_matches('"')
                .rsplit_once('#')
                .map(|(_, name)| name.to_string())
        })
        .collect()
}

fn forwarded(gateway: &FakeUpstream) -> Vec<String> {
    let asked = |text: &str, field: &str| xml::text_of(text, field).unwrap_or_default();
    gateway
        .requests()
        .iter()
        .map(|call| call.text())
        .filter(|text| text.contains("<u:AddPortMapping"))
        .map(|text| {
            let outside = asked(&text, "NewExternalPort");
            format!("{outside} to {}", asked(&text, "NewInternalPort"))
        })
        .collect()
}

fn quick() -> Pace {
    Pace {
        renew: Duration::from_secs(900),
        retry: Duration::ZERO,
        search_every: Duration::from_secs(60),
        patience: Duration::from_secs(600),
        https_patience: Duration::ZERO,
    }
}

fn direct(host: &StubHost, street: Street, pace: Pace) -> Arc<Direct> {
    Arc::new(Direct::new(host.data_dir(), Arc::new(street), pace))
}

#[test]
fn a_router_heard_announcing_itself_forwards_the_https_port_to_this_machine() {
    let gateway = gateway_answering("203.0.113.7");
    let direct = direct(&StubHost::new(), Street::announcing(&gateway), quick());

    direct.step(Wish::Open(4443));

    let status = direct.status();
    assert_eq!(status.state, DirectState::Open);
    assert_eq!(status.address.as_deref(), Some("203.0.113.7:443"));
    assert!(!status.behind_another_router);
    assert!(status.certifiable);
    assert_eq!(
        actions(&gateway),
        ["AddPortMapping", "GetExternalIPAddress"]
    );
    let opened = gateway.requests()[1].text();
    assert!(opened.contains(&format!("<NewInternalClient>{CLIENT}</NewInternalClient>")));
}

#[test]
fn a_router_that_answers_a_search_is_found_too() {
    let gateway = gateway_answering("203.0.113.7");
    let street = Street {
        answered: vec![notice(&gateway)],
        ..Street::default()
    };
    let direct = direct(&StubHost::new(), street, quick());

    direct.step(Wish::Open(4443));

    assert_eq!(direct.status().state, DirectState::Open);
}

#[test]
fn a_router_with_a_private_or_shared_address_of_its_own_stands_behind_another() {
    for public in ["192.168.0.10", "100.72.1.9"] {
        let gateway = gateway_answering(public);
        let direct = direct(&StubHost::new(), Street::announcing(&gateway), quick());

        direct.step(Wish::Open(4443));

        assert!(direct.status().behind_another_router, "{public}");
        assert!(!direct.status().certifiable, "{public}");
        assert_eq!(direct.reached_at(), "", "{public}");
    }
}

#[test]
fn a_router_with_a_public_address_close_to_a_shared_one_stands_behind_nothing() {
    for public in ["100.1.2.3", "203.72.1.9"] {
        let gateway = gateway_answering(public);
        let direct = direct(&StubHost::new(), Street::announcing(&gateway), quick());

        direct.step(Wish::Open(4443));

        assert!(!direct.status().behind_another_router, "{public}");
    }
}

#[test]
fn an_open_port_is_left_alone_until_its_lease_is_due_and_closed_when_turned_off() {
    let gateway = gateway_answering("203.0.113.7");
    let direct = direct(&StubHost::new(), Street::announcing(&gateway), quick());

    direct.step(Wish::Open(4443));
    direct.step(Wish::Open(4443));
    direct.step(Wish::Off);

    assert_eq!(
        actions(&gateway),
        [
            "AddPortMapping",
            "GetExternalIPAddress",
            "DeletePortMapping"
        ]
    );
    assert_eq!(direct.status(), DirectStatus::default());
}

#[test]
fn a_lease_that_is_due_is_renewed() {
    let gateway = gateway_answering("203.0.113.7");
    let pace = Pace {
        renew: Duration::ZERO,
        ..quick()
    };
    let direct = direct(&StubHost::new(), Street::announcing(&gateway), pace);

    direct.step(Wish::Open(4443));
    direct.step(Wish::Open(4443));

    let opened = actions(&gateway)
        .iter()
        .filter(|action| *action == "AddPortMapping")
        .count();
    assert_eq!(opened, 2);
}

#[test]
fn another_port_closes_the_one_held_before_opening_it() {
    let gateway = gateway_answering("203.0.113.7");
    let direct = direct(&StubHost::new(), Street::announcing(&gateway), quick());

    direct.step(Wish::Open(4443));
    direct.step(Wish::Open(8443));

    assert_eq!(actions(&gateway)[2], "DeletePortMapping");
    assert_eq!(forwarded(&gateway), ["443 to 4443", "443 to 8443"]);
}

#[test]
fn https_turned_off_closes_the_port_and_says_why() {
    let gateway = gateway_answering("203.0.113.7");
    let direct = direct(&StubHost::new(), Street::announcing(&gateway), quick());

    direct.step(Wish::Open(4443));
    direct.step(Wish::HttpsOff);

    assert_eq!(
        actions(&gateway).last().map(String::as_str),
        Some("DeletePortMapping")
    );
    assert_eq!(direct.status().state, DirectState::HttpsOff);
}

#[test]
fn a_server_that_is_starting_its_https_is_not_told_off_for_it() {
    let gateway = gateway_answering("203.0.113.7");
    let pace = Pace {
        https_patience: Duration::from_secs(60),
        ..quick()
    };
    let direct = direct(&StubHost::new(), Street::announcing(&gateway), pace);

    direct.step(Wish::HttpsOff);
    let starting = direct.status().state;
    direct.step(Wish::Open(4443));

    assert_eq!(starting, DirectState::Searching);
    assert_eq!(direct.status().state, DirectState::Open);
}

#[test]
fn a_router_that_only_takes_permanent_mappings_gets_one() {
    let gateway = FakeUpstream::local()
        .get("/gatedesc.xml", |_| DESCRIPTION)
        .post("/ctl", |call| {
            if call
                .text()
                .contains("<NewLeaseDuration>3600</NewLeaseDuration>")
            {
                return (500, fault(725, "OnlyPermanentLeasesSupported"));
            }
            (200, soap("<u:Done/>"))
        });
    let direct = direct(&StubHost::new(), Street::announcing(&gateway), quick());

    direct.step(Wish::Open(4443));

    assert_eq!(direct.status().state, DirectState::Open);
    assert!(
        gateway.requests()[2]
            .text()
            .contains("<NewLeaseDuration>0</NewLeaseDuration>")
    );
}

#[test]
fn a_port_another_device_holds_is_reported_and_tried_again_later() {
    let gateway = FakeUpstream::local()
        .get("/gatedesc.xml", |_| DESCRIPTION)
        .post("/ctl", |_| (500, fault(718, "ConflictInMappingEntry")));
    let pace = Pace {
        retry: Duration::from_secs(60),
        ..quick()
    };
    let direct = direct(&StubHost::new(), Street::announcing(&gateway), pace);

    direct.step(Wish::Open(4443));
    direct.step(Wish::Open(4443));

    let status = direct.status();
    assert_eq!(status.state, DirectState::Taken);
    assert_eq!(
        status.detail.as_deref(),
        Some("ConflictInMappingEntry (718)")
    );
    assert_eq!(forwarded(&gateway), ["443 to 4443", "4443 to 4443"]);
}

fn gateway_keeping_443(held: Arc<AtomicBool>) -> FakeUpstream {
    FakeUpstream::local()
        .get("/gatedesc.xml", |_| DESCRIPTION)
        .post("/ctl", move |call| {
            let asked = call.text();
            if asked.contains("GetExternalIPAddress") {
                let ip = "<NewExternalIPAddress>203.0.113.7</NewExternalIPAddress>";
                return (200, soap(ip));
            }
            let taken = asked.contains("<NewExternalPort>443</NewExternalPort>");
            if taken && held.load(Ordering::SeqCst) {
                return (500, fault(718, "ConflictInMappingEntry"));
            }
            (200, soap("<u:Done/>"))
        })
}

#[test]
fn a_router_whose_port_443_is_taken_forwards_the_servers_own_port() {
    let gateway = gateway_keeping_443(Arc::new(AtomicBool::new(true)));
    let direct = direct(&StubHost::new(), Street::announcing(&gateway), quick());

    direct.step(Wish::Open(4443));

    let status = direct.status();
    assert_eq!(status.state, DirectState::Open);
    assert_eq!(status.address.as_deref(), Some("203.0.113.7:4443"));
    assert!(!status.certifiable);
}

#[test]
fn port_443_is_taken_over_once_it_is_free_and_the_other_one_closed() {
    let held = Arc::new(AtomicBool::new(true));
    let gateway = gateway_keeping_443(held.clone());
    let pace = Pace {
        renew: Duration::ZERO,
        ..quick()
    };
    let direct = direct(&StubHost::new(), Street::announcing(&gateway), pace);

    direct.step(Wish::Open(4443));
    held.store(false, Ordering::SeqCst);
    direct.step(Wish::Open(4443));

    assert_eq!(direct.reached_at(), "203.0.113.7:443");
    let closed = gateway.requests().last().unwrap().text();
    assert!(closed.contains("DeletePortMapping"));
    assert!(closed.contains("<NewExternalPort>4443</NewExternalPort>"));
}

#[test]
fn a_server_already_on_port_443_is_refused_once() {
    let gateway = gateway_keeping_443(Arc::new(AtomicBool::new(true)));
    let pace = Pace {
        retry: Duration::from_secs(60),
        ..quick()
    };
    let direct = direct(&StubHost::new(), Street::announcing(&gateway), pace);

    direct.step(Wish::Open(443));

    assert_eq!(direct.status().state, DirectState::Taken);
    assert_eq!(forwarded(&gateway), ["443 to 443"]);
}

#[test]
fn a_router_that_will_not_map_anything_is_a_refusal() {
    let gateway = FakeUpstream::local()
        .get("/gatedesc.xml", |_| DESCRIPTION)
        .post("/ctl", |_| (500, fault(606, "Action not authorized")));
    let direct = direct(&StubHost::new(), Street::announcing(&gateway), quick());

    direct.step(Wish::Open(4443));

    let status = direct.status();
    assert_eq!(status.state, DirectState::Refused);
    assert_eq!(
        status.detail.as_deref(),
        Some("Action not authorized (606)")
    );
}

#[test]
fn a_router_found_once_is_remembered_across_a_restart() {
    let host = StubHost::new();
    let gateway = gateway_answering("203.0.113.7");
    direct(&host, Street::announcing(&gateway), quick()).step(Wish::Open(4443));

    let restarted = direct(&host, Street::default(), quick());
    restarted.step(Wish::Open(4443));

    assert_eq!(restarted.status().state, DirectState::Open);
}

#[test]
fn a_remembered_router_that_stopped_answering_is_forgotten() {
    let host = StubHost::new();
    let gone = Arc::new(AtomicBool::new(false));
    let unplugged = gone.clone();
    let gateway = FakeUpstream::local()
        .get("/gatedesc.xml", |_| DESCRIPTION)
        .post("/ctl", move |_| {
            if unplugged.load(Ordering::SeqCst) {
                return (404, String::new());
            }
            (200, soap("<u:Done/>"))
        });
    direct(&host, Street::announcing(&gateway), quick()).step(Wish::Open(4443));
    gone.store(true, Ordering::SeqCst);

    let restarted = direct(&host, Street::default(), quick());
    restarted.step(Wish::Open(4443));
    let failed = restarted.status();
    restarted.step(Wish::Open(4443));

    assert_eq!(failed.state, DirectState::Unreachable);
    assert_eq!(failed.detail.as_deref(), Some("the router answered 404"));
    assert_eq!(restarted.status().state, DirectState::Searching);
    assert!(!host.data_dir().join(ROUTER_FILE).exists());
}

#[test]
fn a_router_not_heard_yet_is_searched_for_once_a_minute_and_then_given_up_on() {
    let pace = Pace {
        patience: Duration::ZERO,
        ..quick()
    };
    let street = Arc::new(Street::default());
    let direct = Arc::new(Direct::new(
        StubHost::new().data_dir(),
        street.clone(),
        pace,
    ));

    direct.step(Wish::Open(4443));
    direct.step(Wish::Open(4443));

    assert_eq!(street.searches.load(Ordering::SeqCst), 1);
    assert_eq!(direct.status().state, DirectState::NoRouter);
}

#[test]
fn a_router_that_announces_itself_later_is_picked_up_on_the_next_try() {
    let gateway = gateway_answering("203.0.113.7");
    let street = Arc::new(Street::default());
    let direct = Arc::new(Direct::new(
        StubHost::new().data_dir(),
        street.clone(),
        quick(),
    ));

    direct.step(Wish::Open(4443));
    let before = direct.status().state;
    street.announce(&gateway);
    direct.step(Wish::Open(4443));

    assert_eq!(before, DirectState::Searching);
    assert_eq!(direct.status().state, DirectState::Open);
}

#[test]
fn a_router_not_heard_yet_is_not_looked_for_again_before_the_next_try() {
    let gateway = gateway_answering("203.0.113.7");
    let street = Arc::new(Street::default());
    let pace = Pace {
        retry: Duration::from_secs(60),
        ..quick()
    };
    let direct = Arc::new(Direct::new(
        StubHost::new().data_dir(),
        street.clone(),
        pace,
    ));

    direct.step(Wish::Open(4443));
    street.announce(&gateway);
    direct.step(Wish::Open(4443));

    assert_eq!(direct.status().state, DirectState::Searching);
}

#[test]
fn what_keeps_the_host_from_listening_is_shown_while_looking() {
    let street = Street {
        trouble: Some("Address in use".into()),
        ..Street::default()
    };
    let direct = direct(&StubHost::new(), street, quick());

    direct.step(Wish::Open(4443));

    let status = direct.status();
    assert_eq!(status.state, DirectState::Searching);
    assert_eq!(status.detail.as_deref(), Some("Address in use"));
}

#[test]
fn a_router_that_forwards_no_port_is_named_as_the_trouble_while_looking() {
    let gateway = FakeUpstream::local().get("/gatedesc.xml", |_| "<root/>");
    let direct = direct(&StubHost::new(), Street::announcing(&gateway), quick());

    direct.step(Wish::Open(4443));

    let status = direct.status();
    assert_eq!(status.state, DirectState::Searching);
    assert_eq!(
        status.detail.as_deref(),
        Some("the router offers no port mapping")
    );
}

#[test]
fn a_machine_that_left_the_network_asks_the_router_it_remembers_for_nothing() {
    let host = StubHost::new();
    let gateway = gateway_answering("203.0.113.7");
    direct(&host, Street::announcing(&gateway), quick()).step(Wish::Open(4443));

    let moved = Direct::new(host.data_dir(), Arc::new(HostLan), quick());
    moved.step(Wish::Open(4443));

    let status = moved.status();
    assert_eq!(status.state, DirectState::Unreachable);
    assert_eq!(
        status.detail.as_deref(),
        Some("this machine has no address on the local network")
    );
    assert_eq!(forwarded(&gateway), ["443 to 4443"]);
}

fn set(settings: &[(&str, serde_json::Value)]) -> StubHost {
    settings.iter().fold(StubHost::new(), |host, (key, value)| {
        host.with_setting(key, value.clone())
    })
}

#[test]
fn the_wish_follows_the_settings() {
    let direct = ("remoteDirect", json!(true));
    let https = ("httpsEnabled", json!(true));

    assert_eq!(Wish::of(&set(&[])), Wish::Off);
    assert_eq!(
        Wish::of(&set(std::slice::from_ref(&direct))),
        Wish::HttpsOff
    );
    assert_eq!(
        Wish::of(&set(&[direct.clone(), https.clone()])),
        Wish::Open(4443)
    );
    let other = ("httpsPort", json!(8443));
    assert_eq!(
        Wish::of(&set(&[direct.clone(), https.clone(), other])),
        Wish::Open(8443)
    );
    for (port, opened) in [(70000, 4443), (0, 4443), (1, 1)] {
        let port = ("httpsPort", json!(port));
        let host = set(&[direct.clone(), https.clone(), port]);
        assert_eq!(Wish::of(&host), Wish::Open(opened));
    }
}

async fn reconciled(direct: &Arc<Direct>, wish: Wish, state: DirectState) {
    for _ in 0..200 {
        direct.reconcile(wish);
        if direct.status().state == state {
            return;
        }
        tokio::time::sleep(Duration::from_millis(10)).await;
    }
    panic!("never reached {state:?}");
}

#[tokio::test]
async fn reconciling_in_the_background_opens_the_port_and_later_takes_it_back() {
    let gateway = gateway_answering("203.0.113.7");
    let direct = direct(&StubHost::new(), Street::announcing(&gateway), quick());

    reconciled(&direct, Wish::Open(4443), DirectState::Open).await;
    reconciled(&direct, Wish::Off, DirectState::Off).await;

    assert_eq!(
        actions(&gateway),
        [
            "AddPortMapping",
            "GetExternalIPAddress",
            "DeletePortMapping"
        ]
    );
}

#[tokio::test]
async fn closing_takes_the_port_back() {
    let gateway = gateway_answering("203.0.113.7");
    let direct = direct(&StubHost::new(), Street::announcing(&gateway), quick());

    direct.step(Wish::Open(4443));
    direct.close().await;

    assert_eq!(
        actions(&gateway).last().map(String::as_str),
        Some("DeletePortMapping")
    );
    assert_eq!(direct.status().state, DirectState::Off);
}

#[tokio::test]
async fn a_step_that_runs_after_the_port_was_taken_back_opens_nothing_until_it_resumes() {
    let gateway = gateway_answering("203.0.113.7");
    let direct = direct(&StubHost::new(), Street::announcing(&gateway), quick());
    direct.step(Wish::Open(4443));

    direct.close().await;
    direct.step(Wish::Open(4443));
    direct.step(Wish::HttpsOff);

    assert_eq!(direct.status(), DirectStatus::default());
    assert_eq!(forwarded(&gateway), ["443 to 4443"]);

    direct.resume();
    direct.step(Wish::Open(4443));

    assert_eq!(direct.status().state, DirectState::Open);
}
