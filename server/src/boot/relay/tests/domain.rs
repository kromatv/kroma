use kroma_engine::services::relay::{Domain, Signed};

use super::*;

const DOMAIN: &str = "films.example.ch";

impl Fixture {
    fn led_with_domain(&self, pass: &str) {
        let relays = [self.relay_at(&self.relay, "eu1")];
        let way = json!({ "pass": pass, "zone": ZONE, "domain": DOMAIN, "relays": relays });
        store_settings(&self.app, &[(RELAY_SETTING, way)]);
    }

    async fn is_attached(&self, expected: Option<Domain>) {
        let looking = async {
            while self.app.state.relay.domain() != expected {
                tokio::time::sleep(Duration::from_millis(10)).await;
            }
        };
        timeout(SOON, looking).await.expect("the domain the test waits for");
    }
}

#[tokio::test]
async fn a_visitor_reaches_this_server_at_the_domain_its_owner_attached_too() {
    let app = test_app();
    let host = certified(&app, &host_of(&app));
    let domain = certified_in(&app, "relay/domain", DOMAIN);
    let f = Fixture::showing(app, host).await;
    f.led_with_domain("a pass");

    let at_the_domain = f.asks_for(DOMAIN, &domain, f.brings(VISITOR).await).await.unwrap();
    let at_the_host = f.asks(f.brings(VISITOR).await).await.unwrap();

    assert!(at_the_domain.ends_with(VISITOR), "{at_the_domain}");
    assert!(at_the_host.ends_with(VISITOR), "{at_the_host}");
    assert!(f.app.state.direct.origins().contains("https://films.example.ch"));
    f.is_attached(Some(Domain::new(DOMAIN, Signed::Yes))).await;
}

#[tokio::test]
async fn a_domain_that_is_attached_or_taken_away_has_the_server_come_back_with_its_new_pass() {
    let f = Fixture::new().await;
    f.led();
    let (without, _) = f.welcomed().await;

    f.led_with_domain("with a domain");
    assert!(closes(without).await);
    let with = f.welcomed_with("with a domain").await;
    f.led();

    assert!(closes(with).await);
    let _back = f.welcomed_with("a pass").await;
    f.is_attached(None).await;
}

#[tokio::test]
async fn a_domain_with_no_certificate_leaves_the_host_of_the_server_open() {
    let f = Fixture::new().await;
    f.led_with_domain("a pass");

    let answer = f.asks(f.brings(VISITOR).await).await.unwrap();

    assert!(answer.ends_with(VISITOR), "{answer}");
    f.becomes(|route| matches!(route, RelayRoute::Connected { .. })).await;
    let refused = async {
        loop {
            match f.app.state.relay.domain() {
                Some(Domain { why: Some(why), signed: false, .. }) => return why,
                _ => tokio::time::sleep(Duration::from_millis(10)).await,
            }
        }
    };
    let why = timeout(SOON, refused).await.unwrap();
    assert!(why.contains("the certificate authority"), "{why}");
}
