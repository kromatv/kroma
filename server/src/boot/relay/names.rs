use std::time::Duration;

use anyhow::{ensure, Context, Result};
use axum::http::Uri;
use kroma_engine::services::jobs::now_ms;
use kroma_engine::services::relay::{Way, PURPOSE};
use kroma_engine::services::server_key::{identity, RELAY_SETTING};
use kroma_engine::state::SharedState;
use kroma_http::Fetch;
use kroma_pass::Purpose;
use kroma_tls::Herald;
use serde::Deserialize;
use serde_json::json;

const LONGEST_WAIT_SECS: u64 = 120;
const MAX_ANSWER_BYTES: u64 = 4096;
const MAX_TIME_SECS: u32 = 30;

/// Has the licence service publish that this server's own account, and no
/// other, may have a certificate signed for its name. Without that, whoever
/// runs a relay could have one signed for the servers behind it.
pub(super) struct Names(pub(super) SharedState);

#[derive(Deserialize)]
struct Published {
    /// How many seconds before the authorities can be sure to read it.
    wait: u64,
}

#[async_trait::async_trait]
impl Herald for Names {
    async fn asking_from(&self, account: &str) -> Result<()> {
        let (state, account) = (self.0.clone(), account.to_owned());
        let published = tokio::task::spawn_blocking(move || publish(&state, &account)).await??;
        let wait = published.wait.min(LONGEST_WAIT_SECS);
        tokio::time::sleep(Duration::from_secs(wait)).await;
        Ok(())
    }
}

fn publish(state: &SharedState, account: &str) -> Result<Published> {
    let key = identity(&state.settings, &state.db)?;
    let way = Way::read(&state.settings.get(RELAY_SETTING))?;
    let (host, to) = way
        .and_then(|way| Some((way.host(&key.public()), way.names?)))
        .context("the licence service does not certify names yet")?;
    let payload = json!({
        "to": host_of(&to)?,
        "ts": now_ms() / 1000,
        "account": account,
        "host": host,
    })
    .to_string();
    let signature = key.sign(Purpose::Name, &[payload.as_bytes()]);
    let answer = Fetch::new()
        .purpose(PURPOSE)
        .max_time(MAX_TIME_SECS)
        .max_bytes(MAX_ANSWER_BYTES)
        .post_json(
            &to,
            &json!({ "server": key.public(), "payload": payload, "signature": signature }),
        )
        .context("the licence service could not be reached")?;
    ensure!(
        answer.status == 200,
        "the licence service would not publish this server's name (HTTP {})",
        answer.status
    );
    answer.json()
}

fn host_of(url: &str) -> Result<String> {
    let url: Uri = url.parse().context("where names are published is no URL")?;
    ensure!(url.scheme_str() == Some("https"), "names are published over https alone");
    let host = url.host().context("where names are published has no host")?;
    Ok(host.to_owned())
}

#[cfg(test)]
mod tests {
    use std::sync::{Arc, Mutex};

    use kroma_http::{fake, Response};
    use kroma_pass::PublicKey;
    use kroma_tunnel::ServerName;
    use serde_json::Value;

    use super::*;
    use crate::api::test_support::{store_settings, test_app, TestApp};

    const ACCOUNT: &str = "https://authority.test/acct/7";

    struct Service {
        origin: String,
        asked: Arc<Mutex<Vec<Value>>>,
    }

    impl Drop for Service {
        fn drop(&mut self) {
            fake::stop(&self.origin);
        }
    }

    fn service(name: &str, status: u16, answer: Value) -> Service {
        let origin = format!("https://{name}.plus.test");
        let asked: Arc<Mutex<Vec<Value>>> = Arc::default();
        let kept = asked.clone();
        fake::serve(
            &origin,
            Arc::new(move |received| {
                kept.lock().unwrap().push(received.json());
                Response::new(status, answer.to_string())
            }),
        );
        Service { origin, asked }
    }

    fn led(names: Option<String>) -> TestApp {
        let t = test_app();
        let way = json!({ "pass": "a pass", "zone": "kroma.test", "relays": [], "names": names });
        store_settings(&t, &[(RELAY_SETTING, way)]);
        t
    }

    async fn asked(t: &TestApp) -> Result<()> {
        Names(t.state.clone()).asking_from(ACCOUNT).await
    }

    #[tokio::test]
    async fn the_licence_service_is_told_the_account_under_a_signature_of_its_own_purpose() {
        let service = service("told", 200, json!({ "host": "x.kroma.test", "wait": 0 }));
        let t = led(Some(format!("{}/v1/name", service.origin)));

        asked(&t).await.unwrap();

        let asked = service.asked.lock().unwrap()[0].clone();
        let field = |name: &str| asked[name].as_str().unwrap();
        let key: PublicKey = field("server").parse().unwrap();
        let payload = field("payload");
        let signed = |purpose| key.verify(purpose, &[payload.as_bytes()], field("signature"));
        assert_eq!(key, identity(&t.state.settings, &t.state.db).unwrap().public());
        assert!(signed(Purpose::Name).is_ok());
        assert!(signed(Purpose::Plus).is_err());
        let payload: Value = serde_json::from_str(payload).unwrap();
        assert_eq!(payload["account"], ACCOUNT);
        assert_eq!(payload["to"], "told.plus.test");
        assert_eq!(payload["host"], ServerName::of(&key).host("kroma.test"));
        assert!(payload["ts"].as_i64().unwrap() > 1_700_000_000);
    }

    #[tokio::test(start_paused = true)]
    async fn the_records_are_given_the_time_the_service_asks_for_and_two_minutes_at_most() {
        for (name, wait, waited) in [("short", 15, 15), ("long", 9000, 120)] {
            let service = service(name, 200, json!({ "wait": wait }));
            let t = led(Some(format!("{}/v1/name", service.origin)));
            let started = tokio::time::Instant::now();

            asked(&t).await.unwrap();

            assert_eq!(started.elapsed().as_secs(), waited);
        }
    }

    #[tokio::test]
    async fn a_service_that_says_no_or_has_no_such_route_is_an_error() {
        let refusing = service("refusing", 403, json!({ "error": "no-licence" }));
        let plain = "http://plus.test/v1/name".to_owned();

        for (names, told) in [
            (Some(format!("{}/v1/name", refusing.origin)), "HTTP 403"),
            (Some(plain), "https"),
            (None, "does not certify names yet"),
        ] {
            let why = asked(&led(names)).await.unwrap_err().to_string();

            assert!(why.contains(told), "{why}");
        }
    }
}
