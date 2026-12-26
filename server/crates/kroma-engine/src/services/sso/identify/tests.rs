use std::collections::HashMap;

use kroma_primitives::now_secs;
use serde_json::{json, Value};

use super::*;
use crate::services::sso::discovery::discover;
use crate::services::sso::flows::{Flows, Intent, NewFlow, ReturnTo};
use crate::services::sso::testing::{FakeProvider, Forgery};

const REDIRECT: &str = "https://kroma.test/api/auth/sso/callback";

fn lea() -> Value {
    json!({
        "sub": "sub-lea",
        "preferred_username": "lea",
        "email": "lea@id.test",
        "name": "Léa",
        "groups": ["family"],
    })
}

struct Round {
    idp: FakeProvider,
    provider: Provider,
    directory: Directory,
    flows: Flows,
}

impl Round {
    fn new() -> Round {
        let idp = FakeProvider::start();
        Round {
            provider: idp.settings("p0"),
            idp,
            directory: Directory::default(),
            flows: Flows::default(),
        }
    }

    fn authorize(&self) -> (Started, String) {
        let started = self
            .flows
            .start(
                NewFlow {
                    provider_id: "p0".into(),
                    fingerprint: self.provider.fingerprint(),
                    intent: Intent::SignIn { invite: None },
                    origin: "https://kroma.test".into(),
                    return_to: ReturnTo::Web,
                    redirect_uri: REDIRECT.into(),
                },
                "10.0.0.1",
                now_secs(),
            )
            .unwrap();
        let (metadata, _) = self
            .directory
            .lookup(&self.provider.issuer, now_secs())
            .unwrap();
        let url = authorize_url(&metadata, &self.provider, &started, REDIRECT);
        (started, url)
    }

    fn sign_in(&self, claims: Value) -> Result<Identity, IdentifyError> {
        self.sign_in_at(claims, now_secs())
    }

    fn sign_in_at(&self, claims: Value, at: i64) -> Result<Identity, IdentifyError> {
        let (_, url) = self.authorize();
        self.back_from(&self.idp.approve(&url, claims), at)
    }

    fn back_from(&self, address: &str, at: i64) -> Result<Identity, IdentifyError> {
        let (_, query) = address.split_once('?').unwrap();
        let carried: HashMap<String, String> = form_urlencoded::parse(query.as_bytes())
            .into_owned()
            .collect();
        let (state, code) = (&carried["state"], &carried["code"]);
        let flow = self.flows.arrive(state, code, now_secs()).unwrap().flow;
        identify(&self.directory, &self.provider, &flow, code, at)
    }

    fn forged(&self, forgery: Forgery) -> Result<Identity, IdentifyError> {
        self.idp.forge(forgery);
        self.sign_in(lea())
    }
}

#[test]
fn a_person_who_signs_in_at_the_provider_comes_back_as_themselves() {
    let round = Round::new();

    let identity = round.sign_in(lea()).unwrap();

    assert_eq!(identity.issuer, round.idp.issuer);
    assert_eq!(identity.person.subject, "sub-lea");
    assert_eq!(identity.person.email.as_deref(), Some("lea@id.test"));
    assert_eq!(identity.person.groups, ["family"]);
    assert!(!round.idp.calls().contains(&"userinfo".to_string()));
}

#[test]
fn the_provider_is_read_once_and_remembered() {
    let round = Round::new();

    round.sign_in(lea()).unwrap();
    round.sign_in(lea()).unwrap();

    let calls = round.idp.calls();
    assert_eq!(calls.iter().filter(|c| *c == "discovery").count(), 1);
    assert_eq!(calls.iter().filter(|c| *c == "keys").count(), 1);
}

#[test]
fn every_forged_token_is_refused() {
    let round = Round::new();

    for (forgery, error) in [
        (Forgery::Unsigned, TokenError::Algorithm),
        (Forgery::HmacWithThePublicKey, TokenError::Algorithm),
        (Forgery::StrangerKey, TokenError::Signature),
        (Forgery::WrongAudience, TokenError::Audience),
        (Forgery::WrongIssuer, TokenError::Issuer),
        (Forgery::WrongNonce, TokenError::Nonce),
        (Forgery::Expired, TokenError::Expired),
    ] {
        assert_eq!(
            round.forged(forgery),
            Err(IdentifyError::Token(error)),
            "{forgery:?}"
        );
    }
}

#[test]
fn a_code_is_redeemed_once() {
    let round = Round::new();
    let (started, url) = round.authorize();
    let back = round.idp.approve(&url, lea());
    let code = back
        .split("code=")
        .nth(1)
        .unwrap()
        .split('&')
        .next()
        .unwrap();
    let flow = round.flows.arrive(&started.state, "grant", now_secs()).unwrap().flow;
    identify(&round.directory, &round.provider, &flow, code, now_secs()).unwrap();

    let replayed = identify(&round.directory, &round.provider, &flow, code, now_secs());

    assert_eq!(
        replayed,
        Err(IdentifyError::Exchange(ExchangeError::Refused(
            400,
            Some("invalid_grant".into())
        )))
    );
}

#[test]
fn a_code_cannot_be_redeemed_by_a_flow_that_did_not_ask_for_it() {
    let round = Round::new();
    let (_, url) = round.authorize();
    let back = round.idp.approve(&url, lea());
    let code = back
        .split("code=")
        .nth(1)
        .unwrap()
        .split('&')
        .next()
        .unwrap();
    let (other, _) = round.authorize();
    let thief = round.flows.arrive(&other.state, "grant", now_secs()).unwrap().flow;

    let stolen = identify(&round.directory, &round.provider, &thief, code, now_secs());

    assert!(matches!(
        stolen,
        Err(IdentifyError::Exchange(ExchangeError::Refused(400, _)))
    ));
}

#[test]
fn a_wrong_client_secret_is_the_providers_refusal() {
    let mut round = Round::new();
    round.provider.client_secret = "wrong".into();

    let refused = round.sign_in(lea());

    assert_eq!(
        refused,
        Err(IdentifyError::Exchange(ExchangeError::Refused(
            400,
            Some("invalid_client".into())
        )))
    );
}

#[test]
fn the_secret_goes_in_the_body_for_a_provider_that_takes_it_only_there() {
    let round = Round::new();
    round.idp.accept_the_secret_in_the_body_only();

    assert!(round.sign_in(lea()).is_ok());
}

#[test]
fn keys_rotated_since_they_were_read_are_read_again() {
    let round = Round::new();
    round.sign_in(lea()).unwrap();
    round.idp.forge(Forgery::RotatedKey);

    let after_rotation = round.sign_in_at(lea(), now_secs() + 61);

    assert!(after_rotation.is_ok());
    let calls = round.idp.calls();
    assert_eq!(calls.iter().filter(|c| *c == "keys").count(), 2);
}

#[test]
fn an_unknown_key_does_not_refetch_the_keys_more_than_once_a_minute() {
    let round = Round::new();
    round.sign_in(lea()).unwrap();

    let too_soon = round.forged(Forgery::RotatedKey);

    assert_eq!(too_soon, Err(IdentifyError::Token(TokenError::UnknownKey)));
    let calls = round.idp.calls();
    assert_eq!(calls.iter().filter(|c| *c == "keys").count(), 1);
}

#[test]
fn claims_the_token_left_out_come_from_user_info() {
    let round = Round::new();
    round.idp.keep_claims_for_user_info();

    let identity = round.sign_in(lea()).unwrap();

    assert_eq!(identity.person.email.as_deref(), Some("lea@id.test"));
    assert_eq!(identity.person.groups, ["family"]);
    assert!(round.idp.calls().contains(&"userinfo".to_string()));
}

#[test]
fn the_page_of_the_development_provider_signs_in_whoever_is_picked() {
    let round = Round::new();
    let (_, url) = round.authorize();
    let open = |url: &str| kroma_http::Loopback::new().get(url).unwrap();
    let sent_to = |url: &str| open(url).header("location").unwrap().to_string();

    let page = open(&url).text();
    let picked = sent_to(&format!("{url}&as=noah"));
    let denied = sent_to(&format!("{url}&deny=1"));

    assert_eq!(page.matches("class=\"who\"").count(), 3);
    assert!(page.contains("noah@home.test · family, kids") && page.contains("no group"));
    assert_eq!(denied, round.idp.deny(&url));
    let noah = round.back_from(&picked, now_secs()).unwrap();
    assert_eq!(noah.person.subject, "dev-noah");
}

#[test]
fn the_provider_turns_away_a_secret_in_the_wrong_place_and_a_token_it_never_gave() {
    let round = Round::new();
    let (metadata, _) = round
        .directory
        .lookup(&round.provider.issuer, now_secs())
        .unwrap();
    round.idp.accept_the_secret_in_the_body_only();

    let sent = exchange::redeem(&metadata, &round.provider, "code", "verifier", REDIRECT);
    let read = exchange::user_info(&metadata, "made-up", "sub-lea");

    let refusal = ExchangeError::Refused(400, Some("invalid_client".into()));
    assert_eq!(sent.err(), Some(refusal));
    assert_eq!(read, None);
}

#[test]
fn a_provider_no_longer_there_and_one_with_no_secret_are_told_apart() {
    let mut round = Round::new();
    let (mut metadata, _) = round
        .directory
        .lookup(&round.provider.issuer, now_secs())
        .unwrap();
    round.provider.client_secret.clear();

    let public = exchange::redeem(&metadata, &round.provider, "code", "verifier", REDIRECT);
    metadata.token_endpoint = "http://127.0.0.1:1".into();
    let gone = exchange::redeem(&metadata, &round.provider, "code", "verifier", REDIRECT);

    assert!(matches!(public, Err(ExchangeError::Refused(400, _))));
    assert!(matches!(gone, Err(ExchangeError::Unreachable(_))));
}

#[test]
fn groups_are_asked_for_when_the_provider_offers_the_scope() {
    let plain = Round::new();
    let with_groups = Round::new();
    with_groups.idp.offer_scope("groups");

    let (_, plain_url) = plain.authorize();
    let (_, groups_url) = with_groups.authorize();

    assert_eq!(plain.idp.scope_asked(&plain_url), "openid profile email");
    assert_eq!(
        with_groups.idp.scope_asked(&groups_url),
        "openid profile email groups"
    );
}

#[test]
fn the_authorize_address_keeps_a_query_the_provider_already_had() {
    let round = Round::new();
    let (mut metadata, _) = round
        .directory
        .lookup(&round.provider.issuer, now_secs())
        .unwrap();
    metadata.authorization_endpoint.push_str("?tenant=home");
    let (started, _) = round.authorize();

    let url = authorize_url(&metadata, &round.provider, &started, REDIRECT);

    assert!(url.contains("/authorize?tenant=home&response_type=code&"));
}

#[test]
fn an_address_this_server_would_not_call_is_refused_before_any_request() {
    for issuer in [
        "ftp://id.test",
        "http://id.example.com",
        "https://user@id.example.com",
        "not a url",
        "",
    ] {
        assert_eq!(discover(issuer), Err(DiscoveryError::Address), "{issuer}");
    }
}

#[test]
fn a_typed_issuer_may_differ_from_the_published_one_by_a_trailing_slash_only() {
    let idp = FakeProvider::start();

    let with_slash = discover(&format!("{}/", idp.issuer));
    let other_path = discover(&format!("{}/realms/home", idp.issuer));

    assert_eq!(with_slash.map(|m| m.issuer), Ok(idp.issuer.clone()));
    assert_eq!(other_path, Err(DiscoveryError::NoDocument(404)));
}

#[test]
fn a_provider_nothing_answers_for_any_longer_reads_as_unreachable() {
    let mut round = Round::new();
    let (started, _) = round.authorize();
    let flow = round.flows.arrive(&started.state, "grant", now_secs()).unwrap().flow;
    round.provider.issuer = "http://127.0.0.1:1".into();

    let gone = identify(&round.directory, &round.provider, &flow, "code", now_secs());

    let unreachable = |e: &DiscoveryError| matches!(e, DiscoveryError::Unreachable(_));
    assert!(matches!(gone, Err(IdentifyError::Discovery(e)) if unreachable(&e)));
}

#[test]
fn every_failure_has_a_code_and_the_providers_word_is_stripped_to_plain_text() {
    let refused = |said: &str| {
        IdentifyError::Exchange(ExchangeError::Refused(400, Some(said.to_string()))).code()
    };

    assert_eq!(refused("invalid_client"), "exchange.invalid_client");
    assert_eq!(
        refused("<script>alert(1)</script>"),
        "exchange.scriptalert1script"
    );
    assert_eq!(
        IdentifyError::Exchange(ExchangeError::Refused(500, None)).code(),
        "exchange.refused"
    );
    assert_eq!(
        IdentifyError::Exchange(ExchangeError::NoIdToken).code(),
        "exchange.noIdToken"
    );
    assert_eq!(
        IdentifyError::Exchange(ExchangeError::Unreachable("x".into())).code(),
        "exchange.unreachable"
    );
    assert_eq!(
        IdentifyError::Token(TokenError::Audience).code(),
        "token.audience"
    );
    assert_eq!(
        IdentifyError::Discovery(DiscoveryError::IssuerMismatch("x".into())).code(),
        "discovery.issuerMismatch"
    );
    assert_eq!(
        IdentifyError::Discovery(DiscoveryError::Algorithm).code(),
        "discovery.algorithm"
    );
    assert_eq!(provider_said("access_denied"), "provider.access_denied");
    assert_eq!(provider_said("a b\"c"), "provider.abc");
}

#[test]
fn a_provider_that_signs_with_nothing_this_server_accepts_is_refused_when_read() {
    let hmac_only = FakeProvider::start();
    hmac_only.advertise_algorithms(&["HS256"]);
    let mixed = FakeProvider::start();
    mixed.advertise_algorithms(&["HS256", "ES256"]);
    let silent = FakeProvider::start();
    silent.advertise_algorithms(&[]);

    assert_eq!(discover(&hmac_only.issuer), Err(DiscoveryError::Algorithm));
    assert!(discover(&mixed.issuer).is_ok());
    assert!(discover(&silent.issuer).is_ok());
}

#[test]
fn each_way_a_token_is_refused_has_its_own_word() {
    let words = [
        (TokenError::Malformed, "malformed"),
        (TokenError::Algorithm, "algorithm"),
        (TokenError::UnknownKey, "unknownKey"),
        (TokenError::Signature, "signature"),
        (TokenError::Issuer, "issuer"),
        (TokenError::Audience, "audience"),
        (TokenError::Expired, "expired"),
        (TokenError::NotYetValid, "notYetValid"),
        (TokenError::Nonce, "nonce"),
        (TokenError::Subject, "subject"),
    ];

    for (refusal, word) in words {
        let code = IdentifyError::Token(refusal).code();
        assert_eq!(code, format!("token.{word}"));
    }
}

#[test]
fn each_way_a_provider_is_not_read_has_its_own_word() {
    let words = [
        (DiscoveryError::Address, "address"),
        (DiscoveryError::Unreachable("x".into()), "unreachable"),
        (DiscoveryError::NoDocument(404), "noDocument"),
        (DiscoveryError::Unreadable, "unreadable"),
        (DiscoveryError::Endpoint("token_endpoint"), "endpoint"),
        (DiscoveryError::NoKeys, "noKeys"),
    ];

    for (refusal, word) in words {
        assert_eq!(refusal.code(), format!("discovery.{word}"));
    }
}
