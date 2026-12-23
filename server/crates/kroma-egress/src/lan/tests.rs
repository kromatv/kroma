use super::*;

fn home() -> Vec<LocalNetwork> {
    vec![LocalNetwork {
        address: "192.168.1.10".parse().unwrap(),
        prefix: 24,
    }]
}

fn ip(text: &str) -> IpAddr {
    text.parse().unwrap()
}

#[test]
fn an_address_is_public_on_the_lan_or_elsewhere() {
    let places: Vec<Place> = [
        "8.8.8.8",
        "192.168.1.20",
        "239.0.0.250",
        "10.0.0.5",
        "127.0.0.1",
    ]
    .into_iter()
    .map(|address| place_of(ip(address), &home()))
    .collect();

    assert_eq!(
        places,
        [
            Place::Public,
            Place::Lan,
            Place::Lan,
            Place::Elsewhere,
            Place::Elsewhere
        ]
    );
}

#[test]
fn an_interface_with_no_netmask_covers_nothing() {
    let unmasked = [LocalNetwork {
        address: ip("192.168.1.10"),
        prefix: 0,
    }];

    let places: Vec<Place> = ["10.0.0.5", "::1", "0.0.0.5"]
        .into_iter()
        .map(|address| place_of(ip(address), &unmasked))
        .collect();

    assert_eq!(places, [Place::Elsewhere; 3]);
}

#[test]
fn a_broadcast_or_a_group_reaches_this_machine_and_a_neighbour_does_not() {
    let reached: Vec<bool> = [
        "192.168.1.255",
        "255.255.255.255",
        "ff02::1",
        "192.168.1.10",
        "192.168.1.20",
    ]
    .into_iter()
    .map(|address| reaches_this_machine(ip(address), &home()))
    .collect();

    assert_eq!(reached, [true, true, true, true, false]);
}

#[test]
fn the_metadata_addresses_off_the_link_are_known() {
    let known: Vec<bool> = ["100.100.100.200", "fd00:ec2::254", "169.254.169.254"]
        .into_iter()
        .map(|address| is_cloud_metadata(ip(address)))
        .collect();

    assert_eq!(known, [true, true, false]);
}

#[test]
fn this_machines_networks_leave_loopback_and_unmasked_interfaces_out() {
    let networks = interface_networks();

    assert!(
        networks
            .iter()
            .all(|network| !network.address.is_loopback() && network.prefix > 0),
        "{networks:?}"
    );
}

#[test]
fn an_ipv6_address_on_a_network_this_machine_sits_on_is_lan_and_spreads_nowhere() {
    let networks = [LocalNetwork {
        address: ip("fd12::10"),
        prefix: 64,
    }];

    let neighbour = (
        place_of(ip("fd12::20"), &networks),
        spreads(ip("fd12::20"), &networks),
    );
    let group = place_of(ip("ff02::fb"), &[]);

    assert_eq!(neighbour, (Place::Lan, false));
    assert_eq!(group, Place::Lan);
}

#[test]
fn an_address_of_the_other_family_is_on_none_of_this_machines_networks() {
    let place = place_of(ip("fd00::5"), &home());

    assert_eq!(place, Place::Elsewhere);
}

fn network(address: &str, prefix: u8) -> LocalNetwork {
    LocalNetwork {
        address: ip(address),
        prefix,
    }
}

#[test]
fn a_network_holds_the_addresses_under_its_prefix() {
    let holds = |prefix: u8, address: &str| {
        place_of(ip(address), &[network("192.168.1.10", prefix)]) == Place::Lan
    };

    assert!(holds(32, "192.168.1.10"));
    assert!(!holds(32, "192.168.1.11"));
    assert!(holds(1, "172.16.0.1"));
    assert!(!holds(1, "10.0.0.5"));
    assert!(!holds(33, "192.168.1.10"));
}

#[test]
fn the_broadcast_of_a_network_is_its_last_address() {
    let last = |prefix: u8| network("192.168.1.10", prefix).broadcast();

    assert_eq!(last(24), Some(ip("192.168.1.255")));
    assert_eq!(last(30), Some(ip("192.168.1.11")));
    assert_eq!(last(32), None);
    assert_eq!(network("fd12::10", 64).broadcast(), None);
}

#[test]
fn a_group_that_stays_on_the_link_is_lan_and_a_wider_one_is_not() {
    let place = |address: &str| place_of(ip(address), &[]);

    for near in [
        "255.255.255.255",
        "224.0.0.251",
        "239.255.255.250",
        "ff02::fb",
    ] {
        assert_eq!(place(near), Place::Lan, "{near}");
    }
    for far in ["224.0.1.1", "224.1.0.1", "233.0.0.1", "ff05::2"] {
        assert_eq!(place(far), Place::Elsewhere, "{far}");
    }
}

#[test]
fn this_host_is_loopback_an_unspecified_address_or_the_zero_network() {
    for own in [
        "127.0.0.1",
        "0.0.0.0",
        "0.0.0.5",
        "::1",
        "::",
        "::ffff:127.0.0.1",
    ] {
        assert!(is_this_host(ip(own)), "{own}");
    }
    for other in ["1.0.0.5", "192.168.1.10", "fe80::1"] {
        assert!(!is_this_host(ip(other)), "{other}");
    }
}

#[test]
fn a_link_local_address_is_known_in_both_families() {
    for near in ["169.254.1.1", "fe80::1", "febf::1", "::ffff:169.254.1.1"] {
        assert!(is_link_local(ip(near)), "{near}");
    }
    for other in ["169.253.1.1", "fec0::1", "fd00::1"] {
        assert!(!is_link_local(ip(other)), "{other}");
    }
}
