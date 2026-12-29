use std::collections::BTreeMap;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::Arc;

use kroma::http::Response;
use kroma::serde_json::{json, Value};
use kroma::testing::{ctx, with_state, FakeUpstream, Received, StubHost, TestApp};

use super::*;
use crate::access::RemoteAccess;

const KEY: &str = "KROMA-AAAAA-BBBBB-CCCCC-DDDDD-EEEEE";
const SERVER: &str = "c2VydmVyLXB1YmxpYy1rZXktMzItYnl0ZXMtbG9uZyE";

struct Against(String);

impl Module for Against {
    fn routes(&self) -> Routes {
        routes()
    }

    fn state(&self, ctx: &Ctx) -> impl Any + Send + Sync {
        let folder = ctx.data_dir().to_path_buf();
        let plus = Arc::new(Plus::at(&folder, &self.0));
        RemoteAccess {
            plus,
            ..RemoteAccess::new(folder)
        }
    }
}

fn licence(state: &str) -> Value {
    json!({
        "plan": "plus-home",
        "standing": { "state": state, "bps": 100_000_000 },
        "traffic": { "used": 5_000_000_000_u64, "included": 1_000_000_000_000_u64, "resetsAt": 1_801_440_000 },
        "paidUntil": 1_831_536_000,
        "endsAt": 1_832_745_600,
        "renews": true,
        "isManaged": true,
    })
}

fn relay() -> Value {
    json!({ "pass": "v1.a.b", "zone": "relay.test", "relays": [] })
}

fn admitted() -> Value {
    json!({ "relay": relay(), "licence": licence("active") })
}

fn asked(call: &Received) -> Value {
    let envelope: Value = call.json();
    serde_json::from_str(envelope["payload"].as_str().unwrap()).unwrap()
}

fn answering<R: Into<Response>>(
    answer: impl Fn(&Value) -> R + Send + Sync + 'static,
) -> FakeUpstream {
    FakeUpstream::new().post("/v1/server", move |call: &Received| answer(&asked(call)))
}

fn server() -> StubHost {
    StubHost::new().with_server_key(SERVER)
}

fn licensed(host: StubHost, state: &str) -> StubHost {
    kept::keep(&host.data_dir().join(LICENCE_FILE), &licence(state));
    host
}

fn app(service: &FakeUpstream, host: StubHost) -> TestApp {
    let admin = kroma::User::fixture().with(Permission::SettingsManage);
    TestApp::with_host(Against(service.url()), host).signed_in(admin)
}

fn started(service: &FakeUpstream, host: StubHost) -> (Ctx, Arc<Plus>) {
    let ctx = ctx(with_state(&Against(service.url()), host));
    let plus = ctx.state::<RemoteAccess>().unwrap().plus.clone();
    (ctx, plus)
}

fn relays_written(host: &StubHost) -> Vec<Value> {
    let written = host.settings_written();
    written
        .iter()
        .map(|patch| patch["remoteRelay"].clone())
        .collect()
}

#[kroma::test]
async fn a_server_without_a_licence_asks_nobody() {
    let service = answering(|_| admitted());
    let app = app(&service, server());

    let view: Value = app.get("/plus").await.expect(200).json();

    assert_eq!(
        view,
        json!({ "isSupported": true, "licence": null, "problem": null, "isUnpaid": false, "isBuying": false })
    );
    assert!(service.requests().is_empty());
}

#[kroma::test]
async fn a_key_brings_the_licence_and_opens_the_relay() {
    let service = answering(|_| admitted());
    let app = app(&service, server());

    let answer = app
        .put("/plus/key", json!({ "key": format!(" {KEY} ") }))
        .await;

    let outcome: Value = answer.expect(200).json();
    assert_eq!(outcome["view"]["licence"]["plan"], "plus-home");
    assert_eq!(outcome["problem"], Value::Null);
    assert_eq!(relays_written(app.host()), [relay()]);
}

#[kroma::test]
async fn what_is_asked_is_signed_for_the_service_and_says_nothing_of_the_accounts() {
    let service = answering(|_| admitted());
    let app = app(&service, server());

    app.put("/plus/key", json!({ "key": KEY }))
        .await
        .expect(200);

    let envelope: Value = service.requests()[0].json();
    let mut payload = asked(&service.requests()[0]);
    let ts = payload["ts"].take().as_i64().unwrap();
    assert_eq!(envelope["server"], SERVER);
    assert_eq!(
        envelope["signature"],
        format!("signed by {SERVER}: {}", envelope["payload"].as_str().unwrap())
    );
    assert!((now() - ts).abs() < 60);
    assert_eq!(
        payload,
        json!({ "act": "activate", "key": KEY, "to": "plus.kroma.tv", "ts": null })
    );
}

#[kroma::test]
async fn a_licence_is_still_known_after_a_restart() {
    let service = answering(|_| admitted());
    let host = server();
    let app = app(&service, host.clone());
    app.put("/plus/key", json!({ "key": KEY }))
        .await
        .expect(200);

    let restarted = Plus::at(host.data_dir(), &service.url());

    let view = restarted.view(&host);
    assert_eq!(
        view.licence.map(|licence| licence.plan),
        Some("plus-home".to_string())
    );
    assert!(restarted.is_due());
}

#[kroma::test]
async fn a_refusal_says_what_to_do_and_changes_nothing() {
    let refusals = [
        (404, "unknown-key", "unknownKey"),
        (409, "already-licensed", "alreadyLicensed"),
        (429, "moved-too-often", "movedTooOften"),
        (409, "no-licence-or-already-asked", "noLicence"),
        (409, "not-on-sale", "notOnSale"),
        (409, "not-paid-here", "notPaidHere"),
        (429, "too-many-requests", "tooManyRequests"),
        (409, "name-invalid", "nameInvalid"),
        (409, "name-refused", "nameRefused"),
        (409, "name-taken", "nameTaken"),
        (429, "renamed-too-often", "renamedTooOften"),
        (409, "domain-invalid", "domainInvalid"),
        (409, "domain-elsewhere", "domainElsewhere"),
        (503, "dns-silent", "unreachable"),
        (401, "not-signed", "refused"),
        (500, "failed", "unreachable"),
    ];

    for (status, error, problem) in refusals {
        let service = answering(move |_| (status, json!({ "error": error }).to_string()));
        let app = app(&service, server());

        let answer = app.put("/plus/key", json!({ "key": KEY })).await;

        let outcome: Value = answer.expect(200).json();
        assert_eq!(outcome["problem"], problem);
        assert!(app.host().settings_written().is_empty());
    }
}

#[kroma::test]
async fn an_answer_that_is_not_the_services_is_a_refusal() {
    for (status, body) in [(200, "<html>"), (403, "<html>")] {
        let service = answering(move |_| (status, body));
        let app = app(&service, server());

        let outcome: Value = app.post("/plus/key", json!({})).await.expect(200).json();

        assert_eq!(outcome["problem"], "refused");
    }
}

#[kroma::test]
async fn a_server_with_a_wrong_clock_asks_again_with_the_right_time() {
    let theirs = 1_800_000_000;
    let service = answering(move |asked| {
        if asked["ts"] == json!(theirs) {
            return Response::from(admitted());
        }
        Response::new(400, json!({ "error": "clock", "now": theirs }).to_string())
    });
    let app = app(&service, server());

    let answer = app.put("/plus/key", json!({ "key": KEY })).await;

    let outcome: Value = answer.expect(200).json();
    assert_eq!(outcome["problem"], Value::Null);
    assert_eq!(service.requests().len(), 2);
}

#[kroma::test]
async fn a_clock_that_is_refused_twice_is_not_asked_a_third_time() {
    let service = answering(|_| (400, json!({ "error": "clock", "now": 5 }).to_string()));
    let app = app(&service, server());

    let outcome: Value = app.post("/plus/key", json!({})).await.expect(200).json();

    assert_eq!(outcome["problem"], "refused");
    assert_eq!(service.requests().len(), 2);
}

#[kroma::test]
async fn a_server_with_no_key_of_its_own_says_so_and_asks_nobody() {
    let service = answering(|_| admitted());
    let host = StubHost::new();
    let app = app(&service, host);

    let view: Value = app.get("/plus").await.expect(200).json();
    let outcome: Value = app
        .post("/plus/management", json!({}))
        .await
        .expect(200)
        .json();

    assert_eq!(view["isSupported"], false);
    assert_eq!(outcome["problem"], "unsupported");
    assert!(service.requests().is_empty());
}

#[kroma::test]
async fn a_new_key_is_shown_and_the_licence_stays() {
    let service = answering(|_| json!({ "key": KEY }));
    let app = app(&service, licensed(server(), "active"));

    let outcome: Value = app.post("/plus/key", json!({})).await.expect(200).json();

    assert_eq!(asked(&service.requests()[0])["act"], "key");
    assert_eq!(outcome["key"], KEY);
    assert_eq!(outcome["view"]["licence"]["plan"], "plus-home");
}

#[kroma::test]
async fn a_name_goes_to_the_service_and_the_relay_opens_with_its_answer() {
    for name in [json!("max"), json!(null)] {
        let service = answering(|asked| {
            let mut answer = admitted();
            answer["relay"]["host"] = asked["name"].clone();
            answer["licence"]["name"] = asked["name"].clone();
            answer
        });
        let app = app(&service, licensed(server(), "active"));

        let answer = app.put("/plus/name", json!({ "name": name })).await;

        let outcome: Value = answer.expect(200).json();
        assert_eq!(asked(&service.requests()[0])["act"], "name");
        assert_eq!(asked(&service.requests()[0])["name"], name);
        assert_eq!(outcome["view"]["licence"]["name"], name);
        assert_eq!(relays_written(app.host())[0]["host"], name);
    }
}

#[kroma::test]
async fn a_domain_goes_to_the_service_as_typed_and_none_takes_it_away() {
    for domain in [json!("films.example.ch"), json!(null)] {
        let service = answering(|asked| {
            let mut answer = admitted();
            answer["relay"]["domain"] = asked["domain"].clone();
            answer
        });
        let app = app(&service, licensed(server(), "active"));

        let answer = app.put("/plus/domain", json!({ "domain": domain })).await;

        answer.expect(200);
        assert_eq!(asked(&service.requests()[0])["act"], "domain");
        assert_eq!(asked(&service.requests()[0])["domain"], domain);
        assert_eq!(relays_written(app.host())[0]["domain"], domain);
    }
}

#[kroma::test]
async fn a_place_goes_to_the_service_and_the_page_is_told_where_the_relays_are_then() {
    let open = json!([
        { "id": "de", "country": "DE", "city": null },
        { "id": "us-east", "country": "US", "city": "New York" },
    ]);
    for (place, at) in [(json!("us-east"), "us-east"), (json!(null), "de")] {
        let whereabouts = json!({ "chosen": place, "at": at, "open": open });
        let answered = whereabouts.clone();
        let service = answering(move |_| {
            let mut answer = admitted();
            answer["licence"]["place"] = answered.clone();
            answer
        });
        let app = app(&service, licensed(server(), "active"));

        let answer = app.put("/plus/place", json!({ "place": place })).await;

        let outcome: Value = answer.expect(200).json();
        assert_eq!(asked(&service.requests()[0])["act"], "place");
        assert_eq!(asked(&service.requests()[0])["place"], place);
        assert_eq!(outcome["view"]["licence"]["place"], whereabouts);
    }
}

#[kroma::test]
async fn a_licence_given_back_closes_the_relay_and_is_forgotten() {
    let service = answering(|_| json!({ "key": KEY }));
    let host = licensed(server(), "active");
    let app = app(&service, host.clone());

    let outcome: Value = app.delete("/plus/key").await.expect(200).json();

    assert_eq!(asked(&service.requests()[0])["act"], "release");
    assert_eq!(outcome["key"], KEY);
    assert_eq!(outcome["view"]["licence"], Value::Null);
    assert_eq!(relays_written(&host), [Value::Null]);
    assert!(!host.data_dir().join(LICENCE_FILE).exists());
}

#[kroma::test]
async fn a_licence_that_could_not_be_given_back_is_kept() {
    let service = answering(|_| (503, "down"));
    let app = app(&service, licensed(server(), "active"));

    let outcome: Value = app.delete("/plus/key").await.expect(200).json();

    assert_eq!(outcome["problem"], "unreachable");
    assert_eq!(outcome["view"]["licence"]["plan"], "plus-home");
    assert!(app.host().settings_written().is_empty());
}

#[kroma::test]
async fn a_purchase_opens_a_page_and_its_licence_arrives_by_itself() {
    let service = answering(|asked| match asked["act"].as_str() {
        Some("buy") => json!({ "url": "https://pay.test/1" }),
        _ => admitted(),
    });
    let app = app(&service, server());

    let answer = app
        .post("/plus/purchase", json!({ "plan": "plus-home", "every": "month" }))
        .await;
    let bought: Value = answer.expect(200).json();
    let (ctx, plus) = (ctx(app.host().clone()), plus_of(app.host()));
    let is_due = plus.is_due();
    plus.refresh(&ctx).await;
    let view: Value = app.get("/plus").await.expect(200).json();

    let act = asked(&service.requests()[0]);
    assert_eq!(act["plan"], "plus-home");
    assert_eq!(act["every"], "month");
    assert_eq!(bought["url"], "https://pay.test/1");
    assert_eq!(bought["view"]["isBuying"], true);
    assert!(is_due);
    assert_eq!(view["isBuying"], false);
    assert_eq!(view["licence"]["plan"], "plus-home");
}

#[kroma::test]
async fn a_purchase_that_was_refused_waits_for_nothing() {
    let service = answering(|_| (409, json!({ "error": "not-on-sale" }).to_string()));
    let app = app(&service, server());

    let answer = app
        .post("/plus/purchase", json!({ "plan": "plus-home", "every": "year" }))
        .await;

    let outcome: Value = answer.expect(200).json();
    assert_eq!(outcome["problem"], "notOnSale");
    assert_eq!(outcome["view"]["isBuying"], false);
}

fn turned_direct_on(host: &StubHost) -> usize {
    let written = host.settings_written();
    let is_on = |patch: &&_| BTreeMap::get(*patch, DIRECT_SETTING) == Some(&json!(true));
    written.iter().filter(is_on).count()
}

#[kroma::test]
async fn a_key_turns_the_direct_way_in_on_only_when_asked_to() {
    for (sent, turned_on) in [
        (json!({ "key": KEY }), 0),
        (json!({ "key": KEY, "direct": false }), 0),
        (json!({ "key": KEY, "direct": true }), 1),
    ] {
        let service = answering(|_| admitted());
        let app = app(&service, server());

        app.put("/plus/key", sent).await.expect(200);

        assert_eq!(turned_direct_on(app.host()), turned_on);
    }
}

#[kroma::test]
async fn a_key_that_was_refused_opens_nothing() {
    let service = answering(|_| (404, json!({ "error": "unknown-key" }).to_string()));
    let app = app(&service, server());

    app.put("/plus/key", json!({ "key": KEY, "direct": true }))
        .await
        .expect(200);

    assert!(app.host().settings_written().is_empty());
}

#[kroma::test]
async fn a_purchase_turns_the_direct_way_in_on_once_when_its_licence_arrives() {
    let service = answering(|asked| match asked["act"].as_str() {
        Some("buy") => json!({ "url": "https://pay.test/1" }),
        _ => admitted(),
    });
    let app = app(&service, server());
    let wanted = json!({ "plan": "plus-home", "every": "year", "direct": true });

    app.post("/plus/purchase", wanted).await.expect(200);
    let before = turned_direct_on(app.host());
    let (ctx, plus) = (ctx(app.host().clone()), plus_of(app.host()));
    plus.refresh(&ctx).await;
    plus.refresh(&ctx).await;

    assert_eq!(before, 0);
    assert_eq!(turned_direct_on(app.host()), 1);
}

#[kroma::test]
async fn a_licence_that_ended_does_not_end_the_wait_for_the_next_one() {
    let service = answering(|_| json!({ "relay": null, "licence": licence("ended") }));
    let (ctx, plus) = started(&service, licensed(server(), "ended"));
    plus.is_bought();

    plus.refresh(&ctx).await;

    assert!(plus.view(&**ctx).is_buying);
}

#[kroma::test]
async fn whoever_pays_is_sent_to_their_own_page() {
    let service = answering(|_| json!({ "url": "https://pay.test/me" }));
    let app = app(&service, licensed(server(), "active"));

    let outcome: Value = app
        .post("/plus/management", json!({}))
        .await
        .expect(200)
        .json();

    assert_eq!(asked(&service.requests()[0])["act"], "manage");
    assert_eq!(outcome["url"], "https://pay.test/me");
}

#[kroma::test]
async fn the_plans_on_sale_are_read_when_somebody_asks_for_them() {
    let plan = json!({
        "id": "plus-home",
        "monthlyBytes": 1_000_000_000_000_u64,
        "bps": 100_000_000,
        "yearly": { "amount": 2900, "currencies": ["usd", "eur"] },
        "monthly": { "amount": 300, "currencies": ["usd", "eur"] },
        "isAvailable": false,
    });
    let sold = plan.clone();
    let service = FakeUpstream::new().get("/v1/plans", move |_: &Received| {
        json!({ "plans": [sold], "soldIn": ["CH"] })
    });
    let app = app(&service, server());

    let plans: Value = app.get("/plus/plans").await.expect(200).json();

    assert_eq!(plans, json!({ "plans": [plan], "soldIn": ["CH"] }));
}

#[kroma::test]
async fn a_plan_is_paid_by_the_year_and_on_sale_unless_the_service_says_otherwise() {
    let service = FakeUpstream::new().get("/v1/plans", |_: &Received| {
        json!({ "plans": [{
            "id": "plus-home",
            "monthlyBytes": 1,
            "bps": 1,
            "yearly": { "amount": 2900, "currencies": ["usd"] },
        }] })
    });
    let app = app(&service, server());

    let list: Value = app.get("/plus/plans").await.expect(200).json();

    assert_eq!(list["plans"][0]["monthly"], Value::Null);
    assert_eq!(list["plans"][0]["isAvailable"], true);
}

#[kroma::test]
async fn nothing_is_on_sale_while_the_service_is_out_of_reach() {
    let service = FakeUpstream::new().get("/v1/plans", |_: &Received| (503, "down"));
    let app = app(&service, server());

    let plans: Value = app.get("/plus/plans").await.expect(200).json();

    assert_eq!(plans, json!({ "plans": [], "soldIn": [] }));
}

#[kroma::test]
async fn a_service_out_of_reach_leaves_the_licence_and_the_relay_alone() {
    let service = answering(|_| (502, "down"));
    let host = licensed(server(), "active");
    let (ctx, plus) = started(&service, host.clone());

    plus.refresh(&ctx).await;

    let view = plus.view(&**ctx);
    assert_eq!(view.problem, Some(Problem::Unreachable));
    assert!(view.licence.is_some());
    assert!(host.settings_written().is_empty());
    assert!(plus.known().clock.failed && !plus.is_due());
}

#[kroma::test]
async fn a_licence_another_server_took_closes_the_relay_here() {
    let service = answering(|_| json!({ "relay": null, "licence": null }));
    let host = licensed(server(), "active");
    let (ctx, plus) = started(&service, host.clone());

    plus.refresh(&ctx).await;

    assert!(plus.view(&**ctx).licence.is_none());
    assert_eq!(relays_written(&host), [Value::Null]);
}

#[kroma::test]
async fn a_running_module_reads_its_licence_and_closes_the_relay_when_it_stops() {
    let calls = Arc::new(AtomicUsize::new(0));
    let counted = calls.clone();
    let service = answering(move |_| {
        counted.fetch_add(1, Ordering::SeqCst);
        admitted()
    });
    let host = licensed(server(), "active");
    let (ctx, plus) = started(&service, host.clone());

    plus.watch(ctx.clone());
    plus.watch(ctx.clone());
    crate::test_support::eventually(|| async { !host.settings_written().is_empty() }).await;
    plus.stop(&**ctx);
    plus.stop(&**ctx);

    assert_eq!(calls.load(Ordering::SeqCst), 1);
    assert_eq!(relays_written(&host), [relay(), Value::Null]);
}

#[kroma::test]
async fn a_running_module_without_a_licence_asks_nobody() {
    let (ctx, plus) = started(&answering(|_| admitted()), server());

    plus.watch(ctx);
    tokio::task::yield_now().await;

    assert_eq!(plus.known().clock.asked, 0);
}

async fn stopped_with(relay: &Value) -> StubHost {
    let answer = json!({ "relay": relay, "licence": licence("active") });
    let service = answering(move |_| answer.clone());
    let host = licensed(server(), "active");
    let (ctx, plus) = started(&service, host.clone());

    plus.refresh(&ctx).await;
    host
}

#[kroma::test]
async fn a_restarted_server_is_back_in_the_relay_while_the_service_is_down() {
    let last = held::tests::relay_until(now() + 60);
    let host = stopped_with(&last).await;
    let service = answering(|_| (502, "down"));
    let (ctx, plus) = started(&service, host.clone());

    plus.watch(ctx.clone());

    assert_eq!(relays_written(&host), [last.clone(), last]);
}

#[kroma::test]
async fn a_restarted_server_does_not_open_the_relay_with_a_pass_that_is_over() {
    let over = held::tests::relay_until(now());
    let host = stopped_with(&over).await;
    let service = answering(|_| (502, "down"));
    let (ctx, plus) = started(&service, host.clone());

    plus.watch(ctx.clone());

    assert_eq!(relays_written(&host), [over]);
}

fn plus_of(host: &StubHost) -> Arc<Plus> {
    let ctx = ctx(host.clone());
    ctx.state::<RemoteAccess>().unwrap().plus.clone()
}

#[test]
fn a_licence_is_unpaid_from_the_day_after_the_year_paid_for_until_it_ends() {
    let paid_until = licence("active")["paidUntil"].as_i64().unwrap();
    let running: Licence = serde_json::from_value(licence("active")).unwrap();
    let ended: Licence = serde_json::from_value(licence("ended")).unwrap();
    let for_life = Licence {
        paid_until: None,
        ..running.clone()
    };

    assert!(!running.is_unpaid(paid_until));
    assert!(running.is_unpaid(paid_until + 1));
    assert!(!ended.is_unpaid(paid_until + 1));
    assert!(!for_life.is_unpaid(paid_until + 1));
}
