//! Integration tests for signing in through a provider (`src/api/sso/*`):
//! whole rounds through the router against a provider running in-process.

use axum::http::StatusCode;
use serde_json::{json, Value};

use crate::api::test_support::{
    at_provider, get, raw, seed_session, send, test_app_served_at, ProviderRound, Returned, ORIGIN,
};
use crate::db;
use crate::model::Permission;
use crate::services::jobs::now_secs;
use crate::services::settings::{self, Method, NewPeople};
use crate::services::sso::testing::Forgery;

fn lea() -> Value {
    json!({
        "sub": "sub-lea",
        "preferred_username": "lea",
        "email": "lea@id.test",
        "name": "Léa",
        "groups": ["family"],
    })
}

fn creates_accounts() -> ProviderRound {
    at_provider(|p| p.new_people = NewPeople::Create)
}

#[tokio::test]
async fn the_gate_offers_a_live_provider_and_never_its_connection() {
    let round = at_provider(|p| p.label = "Home".into());

    let (status, config) = get(&round.t.app, "/api/auth/config", None).await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(
        config["signIn"]["methods"],
        json!([
            { "id": "password", "kind": "password" },
            { "id": "passkey", "kind": "passkey" },
            { "id": "p0", "kind": "oidc", "label": "Home", "icon": "key" },
        ])
    );
}

#[tokio::test]
async fn a_server_with_no_provider_offers_none() {
    let t = crate::api::test_support::test_app();

    let (_, config) = get(&t.app, "/api/auth/config", None).await;

    assert_eq!(
        config["signIn"]["methods"],
        json!([
            { "id": "password", "kind": "password" },
            { "id": "passkey", "kind": "passkey" },
        ])
    );
}

#[tokio::test]
async fn a_new_person_gets_an_account_and_a_session_that_works() {
    let round = creates_accounts();

    let result = round.sign_in(lea()).await;

    assert_eq!(result["status"], json!("signedIn"));
    assert_eq!(result["user"]["username"], json!("lea"));
    assert_eq!(result["user"]["email"], json!("lea@id.test"));
    assert!(result["accessToken"].is_string());
    assert!(result["mediaTicket"].is_string());
    let token = result["token"].as_str().unwrap();
    let (status, me) = get(&round.t.app, "/api/auth/me", Some(token)).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(me["user"]["username"], json!("lea"));
}

#[tokio::test]
async fn signing_in_again_reaches_the_same_account() {
    let round = creates_accounts();

    let first = round.sign_in(lea()).await;
    let second = round.sign_in(lea()).await;

    assert_eq!(first["user"]["id"], second["user"]["id"]);
    assert_ne!(first["token"], second["token"]);
}

#[tokio::test]
async fn a_person_is_new_the_first_time_they_come_in_and_never_again() {
    let round = creates_accounts();

    let first = round.sign_in(lea()).await;
    let second = round.sign_in(lea()).await;

    assert_eq!(first["isNew"], json!(true));
    assert_eq!(second["isNew"], json!(false));
}

#[tokio::test]
async fn a_person_whose_first_sign_in_was_lost_is_new_when_they_come_back() {
    let round = creates_accounts();
    let (_, started) = round
        .begin("/api/auth/sso/start", None, json!({ "provider": "p0" }))
        .await;
    round.through(&started, lea()).await;

    let back = round.sign_in(lea()).await;

    assert_eq!(db::user_count(&round.t.state.db).unwrap(), 2);
    assert_eq!(back["isNew"], json!(true));
}

#[tokio::test]
async fn a_stranger_waits_for_an_admin_and_gets_in_once_approved() {
    let round = at_provider(|_| {});
    let films = crate::api::test_support::seed_library(&round.t.state, "Films");

    let asked = round.sign_in(lea()).await;
    assert_eq!(asked, json!({ "status": "requested" }));
    assert_eq!(db::user_count(&round.t.state.db).unwrap(), 1);

    let (_, requests) = get(&round.t.app, "/api/admin/join-requests", Some(&round.t.token)).await;
    assert_eq!(requests["waiting"][0]["email"], json!("lea@id.test"));
    assert_eq!(requests["waiting"][0]["provider"], json!("Home"));
    let id = requests["waiting"][0]["id"].as_str().unwrap();
    let (status, approved) = send(
        &round.t.app,
        "POST",
        &format!("/api/admin/join-requests/{id}/approve"),
        Some(&round.t.token),
        Some(json!({ "permissions": ["playback", "requests.create"], "libraries": [films] })),
    )
    .await;
    assert_eq!(status, StatusCode::OK, "{approved}");

    let admitted = round.sign_in(lea()).await;

    assert_eq!(admitted["status"], json!("signedIn"));
    assert_eq!(admitted["isNew"], json!(true));
    assert_eq!(admitted["user"]["id"], approved["user"]["id"]);
    assert_eq!(admitted["user"]["libraries"], json!([films]));
    assert_eq!(
        admitted["user"]["permissions"],
        json!(["playback", "requests.create"])
    );
}

#[tokio::test]
async fn a_declined_stranger_is_refused_until_the_request_is_removed() {
    let round = at_provider(|_| {});
    round.sign_in(lea()).await;
    let (_, requests) = get(&round.t.app, "/api/admin/join-requests", Some(&round.t.token)).await;
    let id = requests["waiting"][0]["id"].as_str().unwrap().to_string();

    let (status, _) = send(
        &round.t.app,
        "POST",
        &format!("/api/admin/join-requests/{id}/decline"),
        Some(&round.t.token),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::NO_CONTENT);
    assert_eq!(
        round.sign_in(lea()).await,
        json!({ "status": "refused", "reason": "blocked" })
    );
    let (_, requests) = get(&round.t.app, "/api/admin/join-requests", Some(&round.t.token)).await;
    assert_eq!(requests["waiting"], json!([]));
    assert_eq!(requests["declined"][0]["id"], json!(id));

    let (status, _) = send(
        &round.t.app,
        "DELETE",
        &format!("/api/admin/join-requests/{id}"),
        Some(&round.t.token),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::NO_CONTENT);
    assert_eq!(round.sign_in(lea()).await, json!({ "status": "requested" }));
}

#[tokio::test]
async fn join_requests_are_for_whoever_manages_users() {
    let round = at_provider(|_| {});
    let (_, member) = seed_session(&round.t.state, "m@test.dev", "m", &[Permission::Playback]);

    for (method, uri) in [
        ("GET", "/api/admin/join-requests"),
        ("POST", "/api/admin/join-requests/x/approve"),
        ("POST", "/api/admin/join-requests/x/decline"),
        ("DELETE", "/api/admin/join-requests/x"),
    ] {
        let body = (method == "POST").then(|| json!({}));
        let (status, _) = send(&round.t.app, method, uri, Some(&member), body).await;
        assert_eq!(status, StatusCode::FORBIDDEN, "{method} {uri}");
    }
    let (status, _) = send(
        &round.t.app,
        "POST",
        "/api/admin/join-requests/made-up/decline",
        Some(&round.t.token),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn an_invitation_accepted_with_the_provider_creates_the_account() {
    let round = at_provider(|p| p.new_people = NewPeople::Invite);
    let (_, invite) = send(
        &round.t.app,
        "POST",
        "/api/invites",
        Some(&round.t.token),
        Some(json!({ "permissions": ["playback", "requests.create"] })),
    )
    .await;

    let uninvited = round.sign_in(lea()).await;
    let invited = round
        .sign_in_with(json!({ "provider": "p0", "invite": invite["token"] }), lea())
        .await;

    assert_eq!(uninvited, json!({ "status": "invitationOnly" }));
    assert_eq!(invited["status"], json!("signedIn"));
    assert_eq!(
        invited["user"]["permissions"],
        json!(["playback", "requests.create"])
    );
}

#[tokio::test]
async fn a_person_outside_the_required_group_is_refused() {
    let round = at_provider(|p| {
        p.new_people = NewPeople::Create;
        p.required_groups = vec!["admins".into()];
    });

    let result = round.sign_in(lea()).await;

    assert_eq!(result, json!({ "status": "refused", "reason": "group" }));
    assert_eq!(db::user_count(&round.t.state.db).unwrap(), 1);
}

#[tokio::test]
async fn a_provider_turned_off_while_a_person_is_at_it_lets_nobody_in() {
    let round = creates_accounts();
    let (status, started) = round
        .begin("/api/auth/sso/start", None, json!({ "provider": "p0" }))
        .await;
    assert_eq!(status, StatusCode::OK, "{started}");
    let state = &round.t.state;
    let mut config = settings::sign_in(&state.settings, None);
    for method in &mut config.methods {
        if let Method::Oidc(provider) = method {
            provider.enabled = false;
        }
    }
    settings::set_sign_in(&state.settings, &state.db, None, config).unwrap();

    let returned = round.through(&started, lea()).await;
    let (_, result) = round.finish(&returned).await;

    assert_eq!(
        result,
        json!({ "status": "failed", "reason": "provider.changed" })
    );
    assert_eq!(db::user_count(&state.db).unwrap(), 1);
}

#[tokio::test]
async fn an_outcome_needs_the_secret_and_the_code_and_is_given_once() {
    let round = creates_accounts();
    let (_, started) = round
        .begin("/api/auth/sso/start", None, json!({ "provider": "p0" }))
        .await;
    let returned = round.through(&started, lea()).await;
    let finish = |keys: Value| async {
        send(&round.t.app, "POST", "/api/auth/sso/finish", None, Some(keys)).await
    };

    let mut without_code = returned.keys();
    without_code["code"] = json!("guessed");
    let mut without_secret = returned.keys();
    without_secret["secret"] = json!("guessed");

    assert_eq!(finish(without_code).await.0, StatusCode::NOT_FOUND);
    assert_eq!(finish(without_secret).await.0, StatusCode::NOT_FOUND);
    assert_eq!(finish(returned.keys()).await.1["status"], json!("signedIn"));
    assert_eq!(finish(returned.keys()).await.0, StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn a_flow_still_at_the_provider_is_pending() {
    let round = creates_accounts();
    let (_, started) = round
        .begin("/api/auth/sso/start", None, json!({ "provider": "p0" }))
        .await;

    let (status, body) = send(
        &round.t.app,
        "POST",
        "/api/auth/sso/finish",
        None,
        Some(json!({ "flowId": started["flowId"], "secret": started["secret"] })),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body, json!({ "status": "pending" }));
}

#[tokio::test]
async fn a_callback_nobody_started_ends_on_the_page_that_says_so() {
    let round = creates_accounts();

    let made_up = round
        .follow(&format!("{ORIGIN}/api/auth/sso/callback?code=x&state=made-up"))
        .await;
    let no_state = round
        .follow(&format!("{ORIGIN}/api/auth/sso/callback?code=x"))
        .await;

    assert_eq!(made_up, (StatusCode::SEE_OTHER, "/sso".to_string()));
    assert_eq!(no_state, (StatusCode::SEE_OTHER, "/sso".to_string()));
}

#[tokio::test]
async fn a_browser_that_opens_the_callback_twice_signs_in_to_one_new_account() {
    let round = creates_accounts();
    let (_, started) = round
        .begin("/api/auth/sso/start", None, json!({ "provider": "p0" }))
        .await;
    let redirect = round
        .idp
        .approve(started["authorizeUrl"].as_str().unwrap(), lea());

    let (dropped, followed) = tokio::join!(round.follow(&redirect), round.follow(&redirect));
    let returned = Returned::from(&started, &followed.1);
    let (_, result) = round.finish(&returned).await;
    let collected = round.follow(&redirect).await;

    assert_eq!(dropped, followed);
    assert_eq!(result["status"], json!("signedIn"));
    assert_eq!(db::user_count(&round.t.state.db).unwrap(), 2);
    assert_eq!(collected, (StatusCode::SEE_OTHER, "/sso".to_string()));
}

#[tokio::test]
async fn a_forged_token_signs_nobody_in_and_says_where_it_broke() {
    let round = creates_accounts();
    round.idp.forge(Forgery::WrongAudience);

    let result = round.sign_in(lea()).await;

    assert_eq!(
        result,
        json!({ "status": "failed", "reason": "token.audience" })
    );
    assert_eq!(db::user_count(&round.t.state.db).unwrap(), 1);
}

#[tokio::test]
async fn a_person_who_says_no_at_the_provider_comes_back_with_its_word() {
    let round = creates_accounts();
    let (_, started) = round
        .begin("/api/auth/sso/start", None, json!({ "provider": "p0" }))
        .await;
    let redirect = round.idp.deny(started["authorizeUrl"].as_str().unwrap());

    let (status, location) = round.follow(&redirect).await;
    let code = location.split("code=").nth(1).unwrap();
    let (_, body) = send(
        &round.t.app,
        "POST",
        "/api/auth/sso/finish",
        None,
        Some(json!({ "flowId": started["flowId"], "secret": started["secret"], "code": code })),
    )
    .await;

    assert_eq!(status, StatusCode::SEE_OTHER);
    assert_eq!(
        body,
        json!({ "status": "failed", "reason": "provider.access_denied" })
    );
}

#[tokio::test]
async fn a_provider_that_sends_no_code_and_a_server_that_cannot_settle_both_say_so() {
    let round = creates_accounts();
    let start = async || {
        round
            .begin("/api/auth/sso/start", None, json!({ "provider": "p0" }))
            .await
            .1
    };
    let (codeless, unsettled) = (start().await, start().await);
    let sent_back = round
        .idp
        .approve(codeless["authorizeUrl"].as_str().unwrap(), lea());
    let (address, query) = sent_back.split_once('?').unwrap();
    let state = query.split('&').find(|p| p.starts_with("state=")).unwrap();

    let (_, no_code) = round.follow(&format!("{address}?{state}")).await;
    round.t.sql("DROP TABLE identities");
    let broken = round.through(&unsettled, lea()).await;

    let keys = json!({
        "flowId": codeless["flowId"], "secret": codeless["secret"],
        "code": no_code.split("code=").nth(1).unwrap(),
    });
    let (_, no_code) = send(&round.t.app, "POST", "/api/auth/sso/finish", None, Some(keys)).await;
    let (_, broken) = round.finish(&broken).await;
    assert_eq!(
        [no_code["reason"].clone(), broken["reason"].clone()],
        ["provider.no_code", "server.failed"]
    );
}

#[tokio::test]
async fn a_flow_begins_only_from_an_origin_and_only_at_a_live_provider() {
    let round = creates_accounts();
    let start = json!({ "provider": "p0" });

    let (no_origin, _) = send(
        &round.t.app,
        "POST",
        "/api/auth/sso/start",
        None,
        Some(start.clone()),
    )
    .await;
    let (with_path, _, _) = raw(
        &round.t.app,
        "POST",
        "/api/auth/sso/start",
        None,
        Some(start),
        &[("origin", "http://kroma.test/somewhere")],
    )
    .await;
    let (unknown, body) = round
        .begin("/api/auth/sso/start", None, json!({ "provider": "nope" }))
        .await;

    assert_eq!(no_origin, StatusCode::BAD_REQUEST);
    assert_eq!(with_path, StatusCode::BAD_REQUEST);
    assert_eq!(unknown, StatusCode::NOT_FOUND);
    assert_eq!(body["code"], json!("sso.providerUnknown"));
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn a_provider_that_does_not_answer_begins_no_flow_and_says_why() {
    let round = at_provider(|p| p.issuer = "http://127.0.0.1:1".into());

    let (status, body) = round
        .begin("/api/auth/sso/start", None, json!({ "provider": "p0" }))
        .await;

    assert_eq!(status, StatusCode::BAD_GATEWAY);
    assert_eq!(body["code"], "sso.providerUnreachable");
    assert_eq!(body["reason"], "discovery.unreachable");
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn a_provider_the_owner_turned_off_begins_no_sign_in() {
    let round = at_provider(|p| p.enabled = false);

    let (status, body) = round
        .begin("/api/auth/sso/start", None, json!({ "provider": "p0" }))
        .await;

    assert_eq!(status, StatusCode::NOT_FOUND);
    assert_eq!(body["code"], "sso.providerUnknown");
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn one_address_cannot_open_flows_without_end() {
    let round = creates_accounts();
    let start = || round.begin("/api/auth/sso/start", None, json!({ "provider": "p0" }));

    for _ in 0..32 {
        assert_eq!(start().await.0, StatusCode::OK);
    }
    let (status, body) = start().await;

    assert_eq!(status, StatusCode::TOO_MANY_REQUESTS);
    assert_eq!(body["code"], "sso.tooManyFlows");
}

#[tokio::test]
async fn a_server_with_a_public_address_begins_flows_from_that_origin_alone() {
    let t = test_app_served_at(Some("https://kroma.example"), None);
    let start = |origin: &'static str| {
        let app = t.app.clone();
        async move {
            raw(
                &app,
                "POST",
                "/api/auth/sso/start",
                None,
                Some(json!({ "provider": "p0" })),
                &[("origin", origin)],
            )
            .await
        }
    };

    let (elsewhere, _, refused) = start("https://evil.example").await;
    let (own, _, _) = start("https://kroma.example").await;

    assert_eq!(elsewhere, StatusCode::BAD_REQUEST);
    assert_eq!(refused["code"], json!("sso.originInvalid"));
    assert_eq!(own, StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn the_provider_is_asked_to_come_back_to_this_servers_callback() {
    let round = creates_accounts();

    let (_, started) = round
        .begin("/api/auth/sso/start", None, json!({ "provider": "p0" }))
        .await;

    let url = started["authorizeUrl"].as_str().unwrap();
    assert!(url.starts_with(&format!("{}/authorize?", round.idp.issuer)));
    assert!(url.contains("redirect_uri=http%3A%2F%2Fkroma.test%2Fapi%2Fauth%2Fsso%2Fcallback"));
    assert!(url.contains("code_challenge_method=S256"));
    assert_eq!(started["expiresInSec"], json!(600));
}

#[tokio::test]
async fn a_new_join_request_is_told_once_to_whoever_manages_users() {
    let round = at_provider(|_| {});
    let (_, member) = seed_session(&round.t.state, "m@test.dev", "m", &[Permission::Playback]);

    round.sign_in(lea()).await;
    round.sign_in(lea()).await;

    let (_, owner_inbox) = get(&round.t.app, "/api/notifications", Some(&round.t.token)).await;
    assert_eq!(owner_inbox["unread"], json!(1));
    let told = &owner_inbox["notifications"][0];
    assert_eq!(told["event"], json!("system.join.requested"));
    assert_eq!(told["link"], json!("/admin/users"));
    assert!(told["body"].as_str().unwrap().contains("Léa"), "{told}");
    assert!(told["body"].as_str().unwrap().contains("Home"), "{told}");
    let (_, member_inbox) = get(&round.t.app, "/api/notifications", Some(&member)).await;
    assert_eq!(member_inbox["unread"], json!(0));
}

#[tokio::test]
async fn a_native_app_names_its_server_and_comes_back_on_its_own_scheme() {
    let round = creates_accounts();
    let (status, started) = send(
        &round.t.app,
        "POST",
        "/api/auth/sso/start",
        None,
        Some(json!({ "provider": "p0", "returnTo": "app", "origin": ORIGIN })),
    )
    .await;
    assert_eq!(status, StatusCode::OK, "{started}");
    let redirect = round
        .idp
        .approve(started["authorizeUrl"].as_str().unwrap(), lea());

    let (status, location) = round.follow(&redirect).await;

    assert_eq!(status, StatusCode::SEE_OTHER);
    assert!(location.starts_with("kroma://sso?flow="), "{location}");
    let code = location.split("code=").nth(1).unwrap();
    let (_, result) = send(
        &round.t.app,
        "POST",
        "/api/auth/sso/finish",
        None,
        Some(json!({ "flowId": started["flowId"], "secret": started["secret"], "code": code })),
    )
    .await;
    assert_eq!(result["status"], json!("signedIn"));
}

#[tokio::test]
async fn an_app_cannot_begin_a_flow_under_an_origin_the_operator_did_not_name() {
    let t = test_app_served_at(Some("https://kroma.example"), None);

    let (status, refused) = send(
        &t.app,
        "POST",
        "/api/auth/sso/start",
        None,
        Some(json!({ "provider": "p0", "returnTo": "app", "origin": "https://evil.example" })),
    )
    .await;

    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert_eq!(refused["code"], json!("sso.originInvalid"));
}

#[tokio::test]
async fn a_waiting_request_is_listed_under_a_name_no_account_has() {
    let round = at_provider(|_| {});
    seed_session(&round.t.state, "other@test.dev", "lea", &[Permission::Playback]);
    round.sign_in(lea()).await;

    let (_, requests) = get(&round.t.app, "/api/admin/join-requests", Some(&round.t.token)).await;
    let waiting = &requests["waiting"][0];
    let (status, approved) = send(
        &round.t.app,
        "POST",
        &format!("/api/admin/join-requests/{}/approve", waiting["id"].as_str().unwrap()),
        Some(&round.t.token),
        Some(json!({ "username": waiting["username"], "permissions": ["playback"] })),
    )
    .await;

    assert_eq!(waiting["username"], json!("lea2"));
    assert_eq!(status, StatusCode::OK, "{approved}");
    assert_eq!(approved["user"]["username"], json!("lea2"));
}

#[tokio::test]
async fn a_person_the_provider_gives_no_address_for_is_refused_by_name() {
    let round = creates_accounts();

    let result = round
        .sign_in(json!({ "sub": "sub-max", "preferred_username": "max" }))
        .await;

    assert_eq!(result, json!({ "status": "refused", "reason": "noEmail" }));
}

#[tokio::test]
async fn an_invitation_nobody_sent_is_refused_by_name() {
    let round = at_provider(|p| p.new_people = NewPeople::Invite);

    let result = round
        .sign_in_with(json!({ "provider": "p0", "invite": "made-up" }), lea())
        .await;

    assert_eq!(
        result,
        json!({ "status": "refused", "reason": "inviteInvalid" })
    );
}

#[tokio::test]
async fn a_stranger_is_refused_while_the_waiting_list_is_full() {
    let round = at_provider(|_| {});
    let now = now_secs();
    for n in 0..20 {
        let subject = format!("sub-{n}");
        let applicant = db::Applicant {
            issuer: "https://id.test",
            subject: &subject,
            username: &subject,
            email: &format!("{subject}@id.test"),
            name: None,
        };
        let list = db::WaitingList {
            now,
            expired_before: 0,
            max_waiting: 20,
        };
        db::file_join_request(&round.t.state.db, &applicant, &list).unwrap();
    }

    let result = round.sign_in(lea()).await;

    assert_eq!(result, json!({ "status": "refused", "reason": "full" }));
}

#[tokio::test]
async fn a_sign_in_whose_account_is_deleted_before_it_is_collected_reads_as_lapsed() {
    let round = creates_accounts();
    let admitted = round.sign_in(lea()).await;
    let (_, started) = round
        .begin("/api/auth/sso/start", None, json!({ "provider": "p0" }))
        .await;
    let returned = round.through(&started, lea()).await;
    db::delete_user(&round.t.state.db, admitted["user"]["id"].as_str().unwrap()).unwrap();

    let (status, body) = round.finish(&returned).await;

    assert_eq!(status, StatusCode::NOT_FOUND);
    assert_eq!(body["code"], json!("sso.flowExpired"));
}
