use super::*;

fn exchange(port: u16) -> Exchange {
    Exchange {
        purpose: "test-backlog",
        method: "GET",
        host: "example.test".to_string(),
        port,
        route: Route::Blocked,
        status: None,
        bytes_in: 0,
        bytes_out: 0,
        duration_ms: 0,
        error: None,
        rule: None,
    }
}

#[test]
fn the_backlog_keeps_the_first_exchanges_and_drops_the_rest() {
    let mut pending = Vec::new();

    for port in 0..=MAX_PENDING as u16 {
        keep(&mut pending, exchange(port), SystemTime::UNIX_EPOCH);
    }

    assert_eq!(pending.len(), MAX_PENDING);
    assert_eq!(pending.first().map(|(kept, _)| kept.port), Some(0));
    assert_eq!(
        pending.last().map(|(kept, _)| kept.port),
        Some(MAX_PENDING as u16 - 1)
    );
}

fn opened(decision: Decision) -> (Exchange, Option<String>) {
    let rule = Some("r-1".to_string());
    let ruling = Ruling { decision, rule };
    Exchange::direct_only("test", "GET", "example.test".into(), 443, ruling, "no proxy")
}

fn on_the_route(route: Route) -> Exchange {
    Exchange {
        purpose: "test",
        route,
        rule: Some("r-1".to_string()),
        ..exchange(443)
    }
}

#[test]
fn a_direct_call_opens_on_the_direct_route_with_the_rule_that_let_it() {
    let direct = opened(Decision::Direct);

    assert_eq!(direct, (on_the_route(Route::Direct), None));
}

#[test]
fn a_blocked_call_is_refused_with_the_gate_reason() {
    let blocked = opened(Decision::Block("off hours".into()));

    let refusal = format!("{BLOCKED}: off hours");
    assert_eq!(blocked, (on_the_route(Route::Blocked), Some(refusal)));
}

#[test]
fn a_call_sent_to_a_proxy_is_refused_with_the_client_reason() {
    let proxied = opened(Decision::Proxy("socks5://127.0.0.1:9".into()));

    let refusal = format!("{BLOCKED}: no proxy");
    assert_eq!(proxied, (on_the_route(Route::Blocked), Some(refusal)));
}
