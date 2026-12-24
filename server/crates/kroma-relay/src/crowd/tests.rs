use super::*;

fn ip(text: &str) -> IpAddr {
    text.parse().unwrap()
}

#[test]
fn an_address_holds_so_many_places_and_a_freed_one_is_taken_again() {
    let crowd = Crowd::new(10, 2);
    let first = crowd.admit(ip("81.2.69.160"));
    let _second = crowd.admit(ip("::ffff:81.2.69.160")).unwrap();

    assert!(crowd.admit(ip("81.2.69.160")).is_none());
    assert!(crowd.admit(ip("81.2.69.161")).is_some());
    drop(first);
    assert!(crowd.admit(ip("81.2.69.160")).is_some());
}

#[test]
fn one_ipv6_network_counts_as_one_address() {
    let crowd = Crowd::new(10, 1);
    let _place = crowd.admit(ip("2001:db8:1:2::1")).unwrap();

    assert!(crowd.admit(ip("2001:db8:1:2:ffff::9")).is_none());
    assert!(crowd.admit(ip("2001:db8:1:3::1")).is_some());
}

#[test]
fn everybody_together_holds_so_many_and_nothing_is_left_once_they_go() {
    let crowd = Crowd::new(2, 2);
    let places: Vec<_> = ["81.2.69.160", "81.2.69.161", "81.2.69.162"]
        .map(|from| crowd.admit(ip(from)))
        .into();

    assert!(places[1].is_some() && places[2].is_none());
    drop(places);
    assert_eq!(crowd.held().all, 0);
    assert!(crowd.held().houses.is_empty());
    assert!(crowd.held().streets.is_empty());
    assert!(crowd.held().by_size.is_empty());
}

fn is_given_away(place: &Place) -> bool {
    place.given_away.is_cancelled()
}

#[test]
fn a_full_relay_takes_the_newest_place_of_the_fullest_network_for_a_newcomer() {
    let crowd = Crowd::new(4, 4);
    let few = crowd.admit(ip("81.2.69.160")).unwrap();
    let many = ["9.9.9.1", "9.9.9.2", "9.9.9.3"].map(|from| crowd.admit(ip(from)).unwrap());

    let newcomer = crowd.admit(ip("81.2.70.1"));

    assert!(newcomer.is_some());
    assert_eq!(many.each_ref().map(is_given_away), [false, false, true]);
    assert!(!is_given_away(&few));
    assert_eq!(crowd.held().all, 4);
}

#[test]
fn a_network_never_takes_a_place_to_hold_as_many_as_the_one_it_comes_from() {
    let crowd = Crowd::new(4, 4);
    let held = ["9.9.9.1", "9.9.9.2", "81.2.69.1", "81.2.69.2"];
    let _held = held.map(|from| crowd.admit(ip(from)).unwrap());

    let _newcomer = crowd.admit(ip("81.2.70.1")).unwrap();

    assert!(crowd.admit(ip("81.2.70.1")).is_none());
    assert!(crowd.admit(ip("9.9.9.3")).is_none());
}

#[test]
fn a_place_given_away_is_not_freed_a_second_time_when_it_drops() {
    let crowd = Crowd::new(2, 2);
    let old = crowd.admit(ip("9.9.9.1")).unwrap();
    let given = crowd.admit(ip("9.9.9.1")).unwrap();
    let _newcomer = crowd.admit(ip("81.2.69.160")).unwrap();

    assert!(is_given_away(&given) && !is_given_away(&old));
    drop(given);

    assert_eq!(crowd.held().all, 2);
    assert_eq!(crowd.held().houses[&ip("9.9.9.1")], 1);
}

#[test]
fn the_networks_of_one_ipv6_owner_give_way_together() {
    let crowd = Crowd::new(3, 1);
    let many = ["2001:db8:1:1::1", "2001:db8:1:2::1", "2001:db8:1:ffff::1"];
    let many = many.map(|from| crowd.admit(ip(from)).unwrap());

    let _newcomer = crowd.admit(ip("2001:db8:2::1")).unwrap();

    assert_eq!(many.each_ref().map(is_given_away), [false, false, true]);
    assert!(crowd.admit(ip("2001:db8:1:3::1")).is_none());
}

#[tokio::test]
async fn whoever_waits_for_it_hears_that_a_place_is_given_away() {
    let crowd = Crowd::new(2, 2);
    let _old = crowd.admit(ip("9.9.9.1")).unwrap();
    let given = crowd.admit(ip("9.9.9.1")).unwrap();
    let heard = tokio::spawn(given.given_away());

    let _newcomer = crowd.admit(ip("81.2.69.160")).unwrap();

    assert!(heard.await.is_ok());
}
