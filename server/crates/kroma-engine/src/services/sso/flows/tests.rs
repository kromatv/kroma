use super::*;
use crate::services::sso::admit::{Identity, Refusal, Waiting};
use crate::services::sso::person::Person;

const NOW: i64 = 1_800_000_000;

fn new_flow() -> NewFlow {
    NewFlow {
        provider_id: "p0".into(),
        fingerprint: "fp".into(),
        intent: Intent::SignIn { invite: None },
        origin: "https://kroma.test".into(),
        return_to: ReturnTo::Web,
        redirect_uri: "https://kroma.test/api/auth/sso/callback".into(),
    }
}

fn started(flows: &Flows) -> Started {
    flows.start(new_flow(), "10.0.0.1", NOW).expect("a flow")
}

fn signed_in() -> Outcome {
    Outcome::SignedIn {
        user_id: "u1".into(),
        created: false,
    }
}

fn waiting() -> Outcome {
    Outcome::Waiting(
        Waiting::Requested { filed: true },
        Identity {
            issuer: "https://id.test".into(),
            person: Person {
                subject: "sub-lea".into(),
                username: None,
                email: None,
                name: None,
                groups: Vec::new(),
            },
        },
    )
}

fn back(flows: &Flows, started: &Started, outcome: Outcome) -> String {
    flows.arrive(&started.state, "grant", NOW).expect("the flow");
    flows.settle(&started.id, outcome).expect("a code")
}

#[test]
fn a_flow_carries_what_the_callback_needs_and_a_challenge_of_its_verifier() {
    let flows = Flows::default();

    let started = started(&flows);
    let flow = flows.arrive(&started.state, "grant", NOW).unwrap().flow;

    assert_eq!(flow.id, started.id);
    assert_eq!(flow.nonce, started.nonce);
    assert_eq!(challenge_of(&flow.verifier), started.challenge);
    assert_eq!(flow.redirect_uri, "https://kroma.test/api/auth/sso/callback");
}

#[test]
fn the_challenge_is_the_one_rfc_7636_gives_for_its_example_verifier() {
    assert_eq!(
        challenge_of("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"),
        "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM"
    );
}

#[test]
fn a_redirect_opened_twice_is_settled_by_the_first_arrival_only() {
    let flows = Flows::default();
    let started = started(&flows);

    let first = flows.arrive(&started.state, "grant", NOW).unwrap();
    let again = flows.arrive(&started.state, "grant", NOW).unwrap();

    assert!(first.is_first);
    assert!(!again.is_first);
    assert_eq!(first.flow, again.flow);
}

#[test]
fn a_state_with_another_answer_or_made_up_finds_nothing() {
    let flows = Flows::default();
    let started = started(&flows);
    back(&flows, &started, signed_in());

    assert!(flows.arrive(&started.state, "guessed", NOW).is_none());
    assert!(flows.arrive("made-up", "grant", NOW).is_none());
}

#[tokio::test]
async fn every_arrival_of_a_redirect_lands_with_the_same_code() {
    let flows = Flows::default();
    let started = started(&flows);
    let first = flows.arrive(&started.state, "grant", NOW).unwrap();
    let early = flows.arrive(&started.state, "grant", NOW).unwrap();

    let code = flows.settle(&started.id, signed_in());
    let late = flows.arrive(&started.state, "grant", NOW).unwrap();

    assert!(code.is_some());
    assert_eq!(first.landed().await, code);
    assert_eq!(early.landed().await, code);
    assert_eq!(late.landed().await, code);
}

#[tokio::test]
async fn an_arrival_whose_flow_ends_first_lands_nowhere() {
    let flows = Flows::default();
    let started = started(&flows);
    let arrival = flows.arrive(&started.state, "grant", NOW).unwrap();

    flows.close(&started.id);

    assert_eq!(arrival.landed().await, None);
}

#[test]
fn an_outcome_is_collected_with_both_halves_and_only_once() {
    let flows = Flows::default();
    let started = started(&flows);
    let code = back(&flows, &started, signed_in());

    let first = flows.collect(&started.id, &started.secret, &code, NOW);
    let second = flows.collect(&started.id, &started.secret, &code, NOW);

    assert!(matches!(first, Collected::Done(done) if done.1 == signed_in()));
    assert_eq!(second, Collected::Unknown);
}

#[test]
fn whoever_started_a_flow_cannot_collect_without_the_code_the_browser_carried() {
    let flows = Flows::default();
    let started = started(&flows);
    back(&flows, &started, signed_in());

    let stolen = flows.collect(&started.id, &started.secret, "guessed", NOW);

    assert_eq!(stolen, Collected::Unknown);
}

#[test]
fn whoever_holds_the_code_cannot_collect_without_the_secret_the_start_returned() {
    let flows = Flows::default();
    let started = started(&flows);
    let code = back(&flows, &started, signed_in());

    let stolen = flows.collect(&started.id, "guessed", &code, NOW);

    assert_eq!(stolen, Collected::Unknown);
}

#[test]
fn a_flow_still_at_the_provider_is_pending_for_its_owner() {
    let flows = Flows::default();
    let started = started(&flows);

    assert_eq!(
        flows.collect(&started.id, &started.secret, "", NOW),
        Collected::Pending
    );

    flows.arrive(&started.state, "grant", NOW);
    assert_eq!(
        flows.collect(&started.id, &started.secret, "", NOW),
        Collected::Pending
    );
}

#[test]
fn an_outcome_cannot_be_parked_twice_or_before_the_person_is_back() {
    let flows = Flows::default();
    let started = started(&flows);

    assert!(flows.settle(&started.id, signed_in()).is_none());

    back(&flows, &started, signed_in());
    assert!(flows.settle(&started.id, signed_in()).is_none());
    assert!(flows.settle("made-up", signed_in()).is_none());
}

#[test]
fn an_identity_waiting_to_be_claimed_stays_until_the_flow_is_closed() {
    let flows = Flows::default();
    let started = started(&flows);
    let code = back(&flows, &started, waiting());

    let first = flows.collect(&started.id, &started.secret, &code, NOW);
    let again = flows.collect(&started.id, &started.secret, &code, NOW);
    flows.close(&started.id);

    assert!(matches!(first, Collected::Done(..)));
    assert_eq!(first, again);
    assert_eq!(
        flows.collect(&started.id, &started.secret, &code, NOW),
        Collected::Unknown
    );
}

#[test]
fn a_flow_lapses_after_ten_minutes_wherever_it_stands() {
    let flows = Flows::default();
    let at_provider = started(&flows);
    let returned = started(&flows);
    let code = back(&flows, &returned, Outcome::Refused(Refusal::Group));
    let later = NOW + FLOW_TTL_SECS;

    assert!(flows.arrive(&at_provider.state, "grant", later).is_none());
    assert_eq!(
        flows.collect(&returned.id, &returned.secret, &code, later),
        Collected::Unknown
    );
}

#[test]
fn one_address_cannot_hold_more_than_its_share_of_open_flows() {
    let flows = Flows::default();
    for _ in 0..MAX_OPEN_PER_ADDRESS {
        started(&flows);
    }

    assert!(flows.start(new_flow(), "10.0.0.1", NOW).is_none());
    assert!(flows.start(new_flow(), "10.0.0.2", NOW).is_some());
    assert!(flows
        .start(new_flow(), "10.0.0.1", NOW + FLOW_TTL_SECS)
        .is_some());
}

fn fill_from_many_addresses(flows: &Flows) {
    for n in 0..MAX_OPEN {
        let address = format!("198.51.100.{}", n / MAX_OPEN_PER_ADDRESS);
        flows.start(new_flow(), &address, NOW).expect("room");
    }
}

#[test]
fn a_full_store_makes_room_from_the_address_that_holds_the_most() {
    let flows = Flows::default();
    fill_from_many_addresses(&flows);

    let newcomer = flows.start(new_flow(), "203.0.113.9", NOW);

    assert!(newcomer.is_some());
    assert_eq!(flows.open.lock().unwrap().len(), MAX_OPEN);
}

#[test]
fn a_flow_that_is_back_from_the_provider_is_never_displaced() {
    let flows = Flows::default();
    fill_from_many_addresses(&flows);
    for entry in flows.open.lock().unwrap().values_mut() {
        entry.stage = Stage::Exchanging;
    }

    let newcomer = flows.start(new_flow(), "203.0.113.9", NOW);

    assert!(newcomer.is_none());
}

#[test]
fn addresses_of_one_ipv6_prefix_share_one_allowance() {
    let flows = Flows::default();
    for n in 0..MAX_OPEN_PER_ADDRESS {
        flows
            .start(new_flow(), &format!("2001:db8:1:1::{n:x}"), NOW)
            .expect("room");
    }

    let same_prefix = flows.start(new_flow(), "2001:db8:1:1::ffff", NOW);
    let others = ["2001:db8:1:2::1", "a proxy that hides it"];
    let others = others.map(|address| flows.start(new_flow(), address, NOW).is_some());

    assert!(same_prefix.is_none());
    assert_eq!(others, [true, true]);
}
