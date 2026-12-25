use super::*;

fn call(using: SocketUse, address: impl Into<SocketAddr>) -> SocketCall<'static> {
    SocketCall {
        proto: SocketProto::Udp,
        using,
        address: address.into(),
        names: &[],
        generation: 0,
    }
}

fn sent_to(host: usize) -> SocketCall<'static> {
    let [.., high, low] = host.to_be_bytes();
    call(SocketUse::Send, ([10, 0, high, low], 7359))
}

fn allowed() -> Option<String> {
    Some("discovery".to_string())
}

#[test]
fn a_ruling_holds_for_ten_seconds() {
    let mut rulings = Rulings::default();
    let start = Instant::now();
    rulings.remember(&sent_to(1), allowed(), start);

    let just_before = rulings.remembered(&sent_to(1), start + RULED_FOR - Duration::from_millis(1));
    let then = rulings.remembered(&sent_to(1), start + RULED_FOR);

    assert_eq!((just_before, then), (Some(allowed()), None));
}

#[test]
fn past_512_rulings_the_old_ones_go_first_and_all_go_when_none_is_old() {
    let mut rulings = Rulings::default();
    let start = Instant::now();
    let later = start + RULED_FOR;
    (0..RULINGS_KEPT / 2).for_each(|host| rulings.remember(&sent_to(host), allowed(), start));
    (RULINGS_KEPT / 2..RULINGS_KEPT)
        .for_each(|host| rulings.remember(&sent_to(host), allowed(), later));
    let full = rulings.kept.len();

    rulings.remember(&sent_to(RULINGS_KEPT), allowed(), later);
    let without_the_old = rulings.kept.len();
    (RULINGS_KEPT + 1..RULINGS_KEPT + RULINGS_KEPT / 2)
        .for_each(|host| rulings.remember(&sent_to(host), allowed(), later));
    let full_again = rulings.kept.len();
    rulings.remember(&sent_to(2 * RULINGS_KEPT), allowed(), later);

    assert_eq!(
        (full, without_the_old),
        (RULINGS_KEPT, RULINGS_KEPT / 2 + 1)
    );
    assert_eq!((full_again, rulings.kept.len()), (RULINGS_KEPT, 1));
}

#[test]
fn an_address_refused_on_eight_ports_hears_nothing_for_ten_seconds() {
    let mut rulings = Rulings::default();
    let start = Instant::now();
    let from = |port: u16| call(SocketUse::Receive, ([192, 168, 1, 66], port));
    let refused = |rulings: &mut Rulings, ports: std::ops::Range<u16>, at| {
        ports.for_each(|port| rulings.remember(&from(port), None, at));
    };

    refused(&mut rulings, 0..7, start);
    let after_seven = rulings.remembered(&from(9), start);
    refused(&mut rulings, 7..8, start);
    let after_eight = rulings.remembered(&from(9), start);
    let once_forgotten = rulings.remembered(&from(9), start + RULED_FOR);
    refused(&mut rulings, 0..7, start + RULED_FOR);
    let after_seven_more = rulings.remembered(&from(9), start + RULED_FOR);

    assert_eq!((after_seven, after_eight), (None, Some(None)));
    assert_eq!((once_forgotten, after_seven_more), (None, None));
}

#[test]
fn only_what_was_refused_on_its_way_in_counts_against_an_address() {
    let mut rulings = Rulings::default();
    let start = Instant::now();
    let at = |using, port: u16| call(using, ([192, 168, 1, 66], port));
    for port in 0..20 {
        rulings.remember(&at(SocketUse::Send, port), None, start);
        rulings.remember(&at(SocketUse::Receive, port), allowed(), start);
    }

    let ruled = rulings.remembered(&at(SocketUse::Receive, 40), start);

    assert_eq!(ruled, None);
}

#[test]
fn past_512_refused_addresses_the_count_of_ports_starts_over() {
    let mut rulings = Rulings::default();
    let start = Instant::now();
    let from = |host: usize| SocketCall {
        using: SocketUse::Receive,
        ..sent_to(host)
    };
    (0..RULINGS_KEPT).for_each(|host| rulings.remember(&from(host), None, start));
    let full = rulings.refused_ports.len();

    rulings.remember(&from(RULINGS_KEPT), None, start);

    assert_eq!((full, rulings.refused_ports.len()), (RULINGS_KEPT, 1));
}
