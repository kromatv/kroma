use std::collections::BTreeMap;
use std::future::Future;
use std::time::Duration;

use anyhow::Result;
use kroma_engine::services::relay::{Measure, Post, Way};
use kroma_engine::services::server_key::{identity, RELAY_SETTING};
use kroma_engine::state::SharedState;
use kroma_pass::Purpose;
use kroma_tunnel::Dial;
use serde_json::json;
use tokio::time::{sleep, timeout, Instant};
use tracing::warn;

use super::dial::ByTheRules;
use super::letter;

const LOOK_EVERY: Duration = Duration::from_secs(5);
const AGAIN_AFTER: Duration = Duration::from_secs(6 * 60 * 60);
const AGAIN_AFTER_A_FAILURE: Duration = Duration::from_secs(15 * 60);
const TRIES: usize = 5;
const BETWEEN_TRIES: Duration = Duration::from_millis(200);
const ANSWER_WITHIN: Duration = Duration::from_secs(3);

/// Measures how far each place with relays is and has the licence service told,
/// once those places change and a few times a day after that.
pub(super) async fn keep(state: SharedState) {
    let mut told: Option<(Measure, Instant)> = None;
    loop {
        told = told_when_due(&state, told).await;
        sleep(LOOK_EVERY).await;
    }
}

async fn told_when_due(
    state: &SharedState,
    told: Option<(Measure, Instant)>,
) -> Option<(Measure, Instant)> {
    let Some(measure) = asked(state).filter(|asked| is_due(told.as_ref(), asked)) else {
        return told;
    };
    let good_for = match tell(state, &measure).await {
        Ok(()) => AGAIN_AFTER,
        Err(why) => {
            warn!("the licence service was not told how far the relays are: {why:#}");
            AGAIN_AFTER_A_FAILURE
        }
    };
    Some((measure, Instant::now() + good_for))
}

fn asked(state: &SharedState) -> Option<Measure> {
    Way::read(&state.settings.get(RELAY_SETTING)).ok()??.measure
}

fn is_due(told: Option<&(Measure, Instant)>, asked: &Measure) -> bool {
    !told.is_some_and(|(measured, until)| measured == asked && Instant::now() < *until)
}

async fn tell(state: &SharedState, measure: &Measure) -> Result<()> {
    let times = times(&measure.posts, |address| async move {
        ByTheRules.dial(&address).await.is_ok()
    })
    .await;
    let (key, to) = (identity(&state.settings, &state.db)?, measure.to.clone());
    let said = json!({ "act": "times", "times": times });
    tokio::task::spawn_blocking(move || letter::send(&key, (&to, Purpose::Plus), said)).await??;
    Ok(())
}

/// The milliseconds until each post answers, without those that mostly do not.
async fn times<F, A>(posts: &[Post], answers: F) -> BTreeMap<String, u64>
where
    F: Fn(String) -> A,
    A: Future<Output = bool>,
{
    let mut times = BTreeMap::new();
    for Post { id, address } in posts {
        if let Some(usual) = usual(|| answers(address.clone())).await {
            times.insert(id.clone(), u64::try_from(usual.as_millis()).unwrap_or(u64::MAX));
        }
    }
    times
}

/// The middle one of a few tries, which one lost packet does not change.
async fn usual<F, A>(answers: F) -> Option<Duration>
where
    F: Fn() -> A,
    A: Future<Output = bool>,
{
    let mut waits = Vec::with_capacity(TRIES);
    for _ in 0..TRIES {
        let started = Instant::now();
        let answered = timeout(ANSWER_WITHIN, answers()).await == Ok(true);
        waits.push(if answered { started.elapsed() } else { Duration::MAX });
        sleep(BETWEEN_TRIES).await;
    }
    waits.sort_unstable();
    Some(waits[TRIES / 2]).filter(|usual| *usual < Duration::MAX)
}

#[cfg(test)]
mod tests {
    use std::sync::{Arc, Mutex};

    use kroma_http::{fake, Response};
    use serde_json::Value;
    use tokio::net::TcpListener;

    use super::*;
    use crate::api::test_support::{store_settings, test_app};

    const NEVER: u64 = u64::MAX;

    fn post(id: &str, address: &str) -> Post {
        Post { id: id.into(), address: address.into() }
    }

    fn measure(posts: Vec<Post>) -> Measure {
        Measure { to: "https://plus.test/v1/server".into(), posts }
    }

    async fn after(millis: u64) -> bool {
        sleep(Duration::from_millis(millis)).await;
        true
    }

    async fn usual_of(waits: [u64; TRIES]) -> Option<u128> {
        let left = Mutex::new(waits.to_vec());
        let usual = usual(|| after(left.lock().unwrap().remove(0))).await;
        usual.map(|usual| usual.as_millis())
    }

    #[tokio::test(start_paused = true)]
    async fn the_middle_try_counts_so_a_lost_packet_or_two_do_not() {
        assert_eq!(usual_of([14, 1040, 12, NEVER, 11]).await, Some(14));
        assert_eq!(usual_of([14, NEVER, 12, NEVER, NEVER]).await, None);
    }

    #[tokio::test(start_paused = true)]
    async fn a_place_that_refuses_is_left_out() {
        let posts = [post("de", "near:443"), post("us-east", "shut:443")];

        let times = times(&posts, |address| async move { after(20).await && address != "shut:443" });

        assert_eq!(times.await, BTreeMap::from([("de".to_owned(), 20)]));
    }

    #[tokio::test(start_paused = true)]
    async fn the_places_are_measured_again_when_they_change_or_after_a_while() {
        let two = measure(vec![post("de", "a:443"), post("au", "b:443")]);
        let one = measure(vec![post("de", "a:443")]);
        let told = (two.clone(), Instant::now() + AGAIN_AFTER);

        assert!(is_due(None, &two));
        assert!(is_due(Some(&told), &one));
        assert!(!is_due(Some(&told), &two));
        sleep(AGAIN_AFTER).await;
        assert!(is_due(Some(&told), &two));
    }

    #[tokio::test]
    async fn the_licence_service_is_told_what_was_measured_and_soon_again_when_it_was_out() {
        let origin = "https://distance.plus.test";
        let relay = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let address = relay.local_addr().unwrap().to_string();
        let heard: Arc<Mutex<Vec<Value>>> = Arc::default();
        let kept = heard.clone();
        let t = test_app();
        let way = json!({
            "pass": "a pass",
            "zone": "kroma.test",
            "relays": [],
            "measure": {
                "to": format!("{origin}/v1/server"),
                "posts": [{ "id": "de", "address": address }],
            },
        });
        store_settings(&t, &[(RELAY_SETTING, way)]);
        fake::serve(
            origin,
            Arc::new(move |received| {
                kept.lock().unwrap().push(received.json());
                Response::new(200, json!({ "noted": true }).to_string())
            }),
        );

        let told = told_when_due(&t.state, None).await;
        let kept_to = told_when_due(&t.state, told.clone()).await;
        fake::stop(origin);
        let missed = told_when_due(&t.state, None).await;

        assert_eq!(told, kept_to);
        assert!(missed.unwrap().1 < told.unwrap().1);
        assert_eq!(heard.lock().unwrap().len(), 1);
        let envelope = heard.lock().unwrap()[0].clone();
        let payload: Value = serde_json::from_str(envelope["payload"].as_str().unwrap()).unwrap();
        assert_eq!(payload["act"], "times");
        assert_eq!(payload["to"], "distance.plus.test");
        assert!(payload["times"]["de"].as_u64().unwrap() < 1000);
    }
}
