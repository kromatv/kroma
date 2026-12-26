use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::thread;
use std::time::{Duration, Instant};

use kroma_module_host::NetworkSeal;

use super::*;

#[test]
fn a_network_name_two_providers_offer_goes_to_the_first() {
    let networks = offering(vec![
        offer("vpn", "127.0.0.1:1000", true),
        offer("vpn", "127.0.0.1:2000", true),
    ]);
    let (network, _pool) = network("network-clash", networks);

    assert_eq!(network.networks().len(), 1);
    assert_eq!(network.networks()[0].endpoint.address, "127.0.0.1:1000");
}

#[test]
fn with_nothing_offered_there_is_nothing_to_stay_behind() {
    let (network, _pool) = network("network-seal-none", offering(Vec::new()));

    assert_eq!(network.seal(), NetworkSeal::None);
}

#[test]
fn a_network_that_is_up_holds_the_seal() {
    let networks = offering(vec![offer("vpn", "127.0.0.1:1000", true)]);
    let (network, _pool) = network("network-seal-up", networks);

    assert_eq!(network.seal(), NetworkSeal::Up);
}

#[test]
fn a_network_that_is_down_breaks_the_seal() {
    let networks = offering(vec![offer("vpn", "127.0.0.1:1000", false)]);
    let (network, _pool) = network("network-seal-down", networks);

    assert_eq!(network.seal(), NetworkSeal::Down);
}

#[test]
fn an_enabled_provider_that_says_nothing_breaks_the_seal() {
    let wordless = Point::stub(NETWORK_POINT, |_, _| None);

    for (tag, networks) in [("absent", Point::absent(NETWORK_POINT)), ("wordless", wordless)] {
        let (network, _pool) = network(&format!("network-seal-{tag}"), networks);
        let network = network.with_providers(Arc::new(|| vec!["tv.kroma.vpn".to_string()]));

        assert_eq!(network.seal(), NetworkSeal::Down, "{tag}");
    }
}

fn switching(up: Arc<AtomicBool>, delay: Duration) -> Point {
    Point::stub(NETWORK_POINT, move |_, _| {
        let was_up = up.load(Ordering::SeqCst);
        thread::sleep(delay);
        Some(json!([offer("vpn", "127.0.0.1:1000", was_up)]))
    })
}

fn seal_within(network: &Network, wanted: NetworkSeal, limit: Duration) -> bool {
    let started = Instant::now();
    while started.elapsed() < limit {
        if network.seal() == wanted {
            return true;
        }
        thread::sleep(Duration::from_millis(10));
    }
    false
}

#[test]
fn a_stale_answer_is_served_at_once_and_replaced_in_the_background() {
    let up = Arc::new(AtomicBool::new(true));
    let (network, _pool) = network("network-offers-stale", switching(up.clone(), Duration::ZERO));
    assert_eq!(network.seal(), NetworkSeal::Up);

    up.store(false, Ordering::SeqCst);
    network.offers.age();

    assert_eq!(network.seal(), NetworkSeal::Up);
    assert!(seal_within(&network, NetworkSeal::Down, Duration::from_secs(5)));
}

#[test]
fn a_slow_provider_never_holds_a_caller_that_has_an_answer() {
    let up = Arc::new(AtomicBool::new(true));
    let (network, _pool) = network("network-offers-slow", switching(up, Duration::from_millis(300)));
    network.seal();
    network.offers.age();

    let started = Instant::now();
    network.seal();
    network.seal();

    assert!(started.elapsed() < Duration::from_millis(250));
}

#[test]
fn the_providers_are_asked_once_while_an_answer_is_on_its_way() {
    let asked = Arc::new(AtomicUsize::new(0));
    let counted = asked.clone();
    let networks = Point::stub(NETWORK_POINT, move |_, _| {
        counted.fetch_add(1, Ordering::SeqCst);
        thread::sleep(Duration::from_millis(100));
        Some(json!([]))
    });
    let (network, _pool) = network("network-offers-once", networks);
    network.seal();
    network.offers.age();

    for _ in 0..20 {
        network.seal();
    }
    thread::sleep(Duration::from_millis(300));

    assert_eq!(asked.load(Ordering::SeqCst), 2);
}
