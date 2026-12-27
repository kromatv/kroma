//! Integration tests for the sign-in admin API (`src/api/admin/sign_in.rs`)
//! and for what its switches do to the password and passkey endpoints.

use axum::http::StatusCode;
use serde_json::{Value, json};

use crate::api::test_support::{
    ORIGIN, PASSWORD, ProviderRound, TestApp, at_provider, get, raw, seed_session_pw, send,
    test_app, test_app_served_at, test_app_with_sign_in_provider,
};
use crate::config::ProviderEnv;
use crate::model::Permission;
use crate::services::sso::testing::{CLIENT_ID, CLIENT_SECRET, FakeProvider};

fn provider_input(idp: &FakeProvider) -> Value {
    json!({
        "kind": "oidc",
        "label": "Home",
        "issuer": idp.issuer,
        "clientId": CLIENT_ID,
        "clientSecret": CLIENT_SECRET,
        "enabled": true,
    })
}

fn named_p0(idp: &FakeProvider) -> Value {
    let mut input = provider_input(idp);
    input["id"] = json!("p0");
    input
}

fn config_with(providers: Value) -> Value {
    methods(true, true, providers)
}

fn methods(password: bool, passkeys: bool, providers: Value) -> Value {
    let mut list = vec![
        json!({ "kind": "password", "enabled": password }),
        json!({ "kind": "passkey", "enabled": passkeys }),
    ];
    list.extend(providers.as_array().cloned().unwrap_or_default());
    json!({ "methods": list })
}

fn provider_of(config: &Value) -> &Value {
    config["methods"]
        .as_array()
        .and_then(|all| all.iter().find(|m| m["kind"] == "oidc"))
        .expect("a provider")
}

fn enabled(config: &Value, kind: &str) -> Value {
    config["methods"]
        .as_array()
        .and_then(|all| all.iter().find(|m| m["kind"] == kind))
        .map(|m| m["enabled"].clone())
        .unwrap_or(Value::Null)
}

async fn save(t: &TestApp, token: &str, body: Value) -> (StatusCode, Value) {
    t.signed_in(token).put("/api/admin/sign-in", body).await
}

async fn read(t: &TestApp) -> Value {
    let (status, _, config) = raw(
        &t.app,
        "GET",
        "/api/admin/sign-in",
        Some(&t.token),
        None,
        &[("origin", ORIGIN)],
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    config
}

async fn password_login(t: &TestApp, username: &str) -> (StatusCode, Value) {
    t.signed_out()
        .post(
            "/api/auth/login",
            json!({ "email": username, "password": PASSWORD }),
        )
        .await
}

#[tokio::test]
async fn a_saved_provider_is_offline_until_tested_and_its_secret_never_comes_back() {
    let t = test_app();
    let idp = FakeProvider::start();

    let (status, _) = save(&t, &t.token, config_with(json!([provider_input(&idp)]))).await;
    let config = read(&t).await;

    assert_eq!(status, StatusCode::NO_CONTENT);
    let provider = provider_of(&config);
    assert_eq!(provider["id"], json!("p0"));
    assert_eq!(provider["hasSecret"], json!(true));
    assert_eq!(provider["tested"], json!(false));
    assert_eq!(provider["live"], json!(false));
    assert_eq!(provider["groupClaim"], json!("groups"));
    assert_eq!(provider["newPeople"], json!("invite"));
    assert!(!config.to_string().contains(CLIENT_SECRET));
    assert_eq!(config["redirectUris"], json!([]));
    let (_, gate) = t.signed_out().get("/api/auth/config").await;
    assert_eq!(gate["signIn"]["methods"].as_array().unwrap().len(), 2);
}

#[tokio::test]
async fn a_test_sign_in_takes_the_provider_live_and_shows_what_it_said() {
    let t = test_app();
    let idp = FakeProvider::start();
    let mut input = provider_input(&idp);
    input["requiredGroups"] = json!(["admins"]);
    save(&t, &t.token, config_with(json!([input]))).await;
    let round = ProviderRound { t, idp };

    let (status, started) = round
        .begin(
            "/api/admin/sign-in/test",
            Some(&round.t.token),
            json!({ "provider": "p0" }),
        )
        .await;
    assert_eq!(status, StatusCode::OK, "{started}");
    let returned = round
        .through(
            &started,
            json!({ "sub": "sub-me", "email": "me@id.test", "groups": ["family"] }),
        )
        .await;
    let (_, result) = round.finish(&returned).await;

    assert_eq!(result["status"], json!("tested"));
    assert_eq!(result["report"]["email"], json!("me@id.test"));
    assert_eq!(result["report"]["groups"], json!(["family"]));
    assert_eq!(result["report"]["admitted"], json!(false));
    assert_eq!(provider_of(&read(&round.t).await)["live"], json!(true));
    let (_, gate) = round.t.signed_out().get("/api/auth/config").await;
    assert_eq!(gate["signIn"]["methods"][2]["id"], json!("p0"));
    assert_eq!(crate::db::user_count(&round.t.state.db).unwrap(), 1);
}

#[tokio::test]
async fn a_test_that_fails_leaves_the_provider_offline() {
    let t = test_app();
    let idp = FakeProvider::start();
    let mut input = provider_input(&idp);
    input["clientSecret"] = json!("wrong");
    save(&t, &t.token, config_with(json!([input]))).await;
    let round = ProviderRound { t, idp };

    let (_, started) = round
        .begin(
            "/api/admin/sign-in/test",
            Some(&round.t.token),
            json!({ "provider": "p0" }),
        )
        .await;
    let returned = round.through(&started, json!({ "sub": "sub-me" })).await;
    let (_, result) = round.finish(&returned).await;

    assert_eq!(
        result,
        json!({ "status": "failed", "reason": "exchange.invalid_client" })
    );
    assert_eq!(provider_of(&read(&round.t).await)["live"], json!(false));
}

#[tokio::test]
async fn an_app_runs_a_test_sign_in_and_comes_back_on_its_own_scheme() {
    let t = test_app();
    let idp = FakeProvider::start();
    save(&t, &t.token, config_with(json!([provider_input(&idp)]))).await;
    let round = ProviderRound { t, idp };
    let (status, started) = round
        .t
        .owner()
        .post(
            "/api/admin/sign-in/test",
            json!({ "provider": "p0", "returnTo": "app", "origin": ORIGIN }),
        )
        .await;
    assert_eq!(status, StatusCode::OK, "{started}");
    let redirect = round.idp.approve(
        started["authorizeUrl"].as_str().unwrap(),
        json!({ "sub": "sub-me" }),
    );

    let (status, location) = round.follow(&redirect).await;

    assert_eq!(status, StatusCode::SEE_OTHER);
    assert!(location.starts_with("kroma://sso?flow="), "{location}");
}

#[tokio::test]
async fn saving_with_a_blank_secret_keeps_a_tested_provider_live() {
    let round = at_provider(|_| {});
    let mut input = provider_input(&round.idp);
    input["id"] = json!("p0");
    input["clientSecret"] = json!("");
    input["label"] = json!("Family");

    let (status, _) = save(&round.t, &round.t.token, config_with(json!([input]))).await;

    assert_eq!(status, StatusCode::NO_CONTENT);
    let config = read(&round.t).await;
    let provider = provider_of(&config);
    assert_eq!(provider["label"], json!("Family"));
    assert_eq!(provider["live"], json!(true));
}

#[tokio::test]
async fn passwords_go_off_only_once_a_provider_is_live() {
    let t = test_app();
    let idp = FakeProvider::start();
    let off = methods(false, true, json!([provider_input(&idp)]));

    let (status, body) = save(&t, &t.token, off).await;

    assert_eq!(status, StatusCode::CONFLICT);
    assert_eq!(body["code"], json!("sso.passwordNeedsProvider"));
    assert_eq!(enabled(&read(&t).await, "password"), json!(true));
}

#[tokio::test]
async fn with_passwords_off_a_member_is_refused_and_an_admin_still_gets_in() {
    let round = at_provider(|_| {});
    seed_session_pw(
        &round.t.state,
        "m@test.dev",
        "member",
        PASSWORD,
        &[Permission::Playback],
    );
    seed_session_pw(
        &round.t.state,
        "a@test.dev",
        "admin",
        PASSWORD,
        &[Permission::Playback, Permission::SettingsManage],
    );
    let mut input = provider_input(&round.idp);
    input["id"] = json!("p0");
    let off = methods(false, true, json!([input]));
    assert_eq!(
        save(&round.t, &round.t.token, off).await.0,
        StatusCode::NO_CONTENT
    );

    let (member, body) = password_login(&round.t, "member").await;
    let (admin, _) = password_login(&round.t, "admin").await;
    let (_, invite) = round.t.owner().post("/api/invites", json!({})).await;
    let (register, _) = round
        .t
        .signed_out()
        .post(
            "/api/auth/register",
            json!({
                "email": "new@test.dev",
                "username": "new",
                "password": PASSWORD,
                "inviteToken": invite["token"],
            }),
        )
        .await;

    assert_eq!(member, StatusCode::FORBIDDEN);
    assert_eq!(body["code"], json!("sso.passwordOff"));
    assert_eq!(admin, StatusCode::OK);
    assert_eq!(register, StatusCode::FORBIDDEN);
    let (_, gate) = round.t.signed_out().get("/api/auth/config").await;
    assert_eq!(
        gate["signIn"]["methods"][0],
        json!({ "id": "passkey", "kind": "passkey" })
    );
}

#[tokio::test]
async fn with_passkeys_off_no_passkey_ceremony_begins() {
    let t = test_app();
    save(&t, &t.token, methods(true, false, json!([]))).await;

    let (sign_in, _, body) = raw(
        &t.app,
        "POST",
        "/api/auth/passkeys/authenticate/start",
        None,
        None,
        &[("origin", ORIGIN)],
    )
    .await;
    let (register, _, _) = raw(
        &t.app,
        "POST",
        "/api/auth/me/passkeys/register/start",
        Some(&t.token),
        None,
        &[("origin", ORIGIN)],
    )
    .await;

    assert_eq!(sign_in, StatusCode::FORBIDDEN);
    assert_eq!(body["code"], json!("sso.passkeysOff"));
    assert_eq!(register, StatusCode::FORBIDDEN);
}

#[tokio::test]
async fn an_address_is_read_before_it_is_saved() {
    let t = test_app();
    let idp = FakeProvider::start();
    let discover = |issuer: String| {
        let (app, token) = (t.app.clone(), t.token.clone());
        async move {
            send(
                &app,
                "POST",
                "/api/admin/sign-in/discover",
                Some(&token),
                Some(json!({ "issuer": issuer })),
            )
            .await
            .1
        }
    };

    let found = discover(format!("{}/", idp.issuer)).await;
    let off_network = discover("http://id.example.com".into()).await;
    let nothing_there = discover(format!("{}/realms/none", idp.issuer)).await;

    assert_eq!(found["ok"], json!(true));
    assert_eq!(found["issuer"], json!(idp.issuer));
    assert_eq!(found["scopes"], json!(["openid", "profile", "email"]));
    assert_eq!(
        off_network,
        json!({ "ok": false, "reason": "discovery.address" })
    );
    assert_eq!(
        nothing_there,
        json!({ "ok": false, "reason": "discovery.noDocument" })
    );
}

#[tokio::test]
async fn a_provider_that_is_not_valid_is_not_saved() {
    let t = test_app();
    let idp = FakeProvider::start();
    let too_long = "x".repeat(513);
    let many =
        |name: &str, count: usize| -> Value { (0..count).map(|n| format!("{name}{n}")).collect() };
    let broken = |field: &str, value: Value| {
        let mut input = provider_input(&idp);
        input[field] = value;
        config_with(json!([input]))
    };

    for (body, code) in [
        (broken("label", json!("  ")), "sso.labelInvalid"),
        (broken("label", json!("x".repeat(41))), "sso.labelInvalid"),
        (
            broken("issuer", json!("http://id.example.com")),
            "sso.issuerInvalid",
        ),
        (
            broken("scopes", json!(["two words"])),
            "sso.providerInvalid",
        ),
        (broken("icon", json!("<svg>")), "sso.providerInvalid"),
        (broken("preset", json!("<svg>")), "sso.providerInvalid"),
        (broken("scopes", json!([too_long])), "sso.providerInvalid"),
        (broken("scopes", many("scope", 33)), "sso.providerInvalid"),
        (
            broken("requiredGroups", many("group", 33)),
            "sso.providerInvalid",
        ),
        (
            broken("requiredGroups", json!([too_long])),
            "sso.providerInvalid",
        ),
        (broken("groupClaim", json!(too_long)), "sso.providerInvalid"),
        (broken("clientId", json!(too_long)), "sso.providerInvalid"),
        (
            broken("clientSecret", json!(too_long)),
            "sso.providerInvalid",
        ),
        (
            broken("issuer", json!(format!("https://id.test/{too_long}"))),
            "sso.issuerInvalid",
        ),
        (
            broken("libraries", many("library", 257)),
            "admin.tooManyLibraries",
        ),
        (
            config_with(json!(vec![provider_input(&idp); 9])),
            "sso.tooManyProviders",
        ),
        (
            config_with(json!([named_p0(&idp), named_p0(&idp)])),
            "sso.providerInvalid",
        ),
    ] {
        let (status, refused) = save(&t, &t.token, body).await;
        assert_eq!(status, StatusCode::BAD_REQUEST, "{code}");
        assert_eq!(refused["code"], json!(code));
    }
    assert_eq!(read(&t).await["methods"].as_array().unwrap().len(), 2);
}

#[tokio::test]
async fn a_provider_may_fill_each_of_its_fields_to_the_limit() {
    let t = test_app();
    let idp = FakeProvider::start();
    let longest = json!("x".repeat(512));
    let many: Vec<String> = (0..32).map(|n| format!("name{n}")).collect();

    for (field, value) in [
        ("label", json!("x".repeat(40))),
        ("icon", json!("brand-2-".repeat(4))),
        ("clientId", longest.clone()),
        ("clientSecret", longest.clone()),
        ("groupClaim", longest),
        ("scopes", json!(many)),
        ("requiredGroups", json!(many)),
    ] {
        let mut input = provider_input(&idp);
        input[field] = value;
        let (status, refused) = save(&t, &t.token, config_with(json!([input]))).await;
        assert_eq!(status, StatusCode::NO_CONTENT, "{field}: {refused}");
    }
}

#[tokio::test]
async fn a_server_signs_in_with_at_most_eight_providers() {
    let t = test_app();
    let idp = FakeProvider::start();
    let saved = async |count: usize| {
        let named = |n: usize| {
            let mut input = provider_input(&idp);
            input["id"] = json!(format!("provider-{n}"));
            input
        };
        let providers: Vec<Value> = (0..count).map(named).collect();
        save(&t, &t.token, config_with(json!(providers))).await
    };

    let (eight, _) = saved(8).await;
    let (nine, refused) = saved(9).await;

    assert_eq!(eight, StatusCode::NO_CONTENT);
    assert_eq!(nine, StatusCode::BAD_REQUEST);
    assert_eq!(refused["code"], json!("sso.tooManyProviders"));
}

#[tokio::test]
async fn a_provider_is_saved_without_the_blanks_and_the_repeats_typed_around_it() {
    let t = test_app();
    let idp = FakeProvider::start();
    let mut input = provider_input(&idp);
    input["label"] = json!("  Home  ");
    input["icon"] = json!("  ");
    input["groupClaim"] = json!(" ");
    input["scopes"] = json!([" openid ", "", "email", "openid"]);
    input["requiredGroups"] = json!(["family", " family "]);
    input["permissions"] = json!(["playback", "requests.create"]);

    let (status, _) = save(&t, &t.token, config_with(json!([input]))).await;

    let config = read(&t).await;
    let provider = provider_of(&config);
    assert_eq!(status, StatusCode::NO_CONTENT);
    assert_eq!(provider["label"], json!("Home"));
    assert_eq!(provider["icon"], json!("key"));
    assert_eq!(provider["groupClaim"], json!("groups"));
    assert_eq!(provider["scopes"], json!(["openid", "email"]));
    assert_eq!(provider["requiredGroups"], json!(["family"]));
    assert_eq!(
        provider["permissions"],
        json!(["playback", "requests.create"])
    );
}

#[tokio::test]
async fn reading_takes_any_admin_and_saving_takes_whoever_manages_settings() {
    let t = test_app();
    let (_, member) = t.member("m");
    let (_, librarian) = t.account("l", &[Permission::Playback, Permission::LibraryManage]);
    let read_as = |token: String| {
        let app = t.app.clone();
        async move { get(&app, "/api/admin/sign-in", Some(&token)).await.0 }
    };

    assert_eq!(read_as(member.clone()).await, StatusCode::FORBIDDEN);
    assert_eq!(read_as(librarian.clone()).await, StatusCode::OK);
    assert_eq!(
        save(&t, &librarian, config_with(json!([]))).await.0,
        StatusCode::FORBIDDEN
    );
    for uri in ["/api/admin/sign-in/discover", "/api/admin/sign-in/test"] {
        let body = json!({ "issuer": "https://id.test", "provider": "p0" });
        let (status, _) = t.signed_in(&librarian).post(uri, body).await;
        assert_eq!(status, StatusCode::FORBIDDEN, "{uri}");
    }
}

#[tokio::test]
async fn a_provider_from_the_environment_is_live_at_once_and_keeps_its_connection() {
    let idp = FakeProvider::start();
    let t = test_app_with_sign_in_provider(ProviderEnv {
        issuer: idp.issuer.clone(),
        client_id: CLIENT_ID.into(),
        client_secret: CLIENT_SECRET.into(),
        label: "Home".into(),
    });
    let mut typed_over = provider_input(&idp);
    typed_over["id"] = json!("env");
    typed_over["issuer"] = json!("https://elsewhere.test");
    typed_over["newPeople"] = json!("create");
    let mut beside = provider_input(&idp);
    beside["issuer"] = json!("");

    let (refused, _) = save(&t, &t.token, config_with(json!([beside]))).await;
    let (status, _) = save(&t, &t.token, config_with(json!([typed_over]))).await;
    let config = read(&t).await;

    assert_eq!(refused, StatusCode::BAD_REQUEST);
    assert_eq!(status, StatusCode::NO_CONTENT);
    let provider = provider_of(&config);
    assert_eq!(provider["fromEnv"], json!(true));
    assert_eq!(provider["live"], json!(true));
    assert_eq!(provider["issuer"], json!(idp.issuer));
    assert_eq!(provider["newPeople"], json!("create"));
    let round = ProviderRound { t, idp };
    let result = round
        .sign_in_with(
            json!({ "provider": "env" }),
            json!({ "sub": "sub-lea", "email": "lea@id.test" }),
        )
        .await;
    assert_eq!(result["status"], json!("signedIn"));
}

#[tokio::test]
async fn the_sign_in_screen_offers_methods_in_the_order_an_admin_saved() {
    let round = at_provider(|_| {});
    let mut provider = provider_input(&round.idp);
    provider["id"] = json!("p0");
    let reordered = json!({ "methods": [
        provider,
        { "kind": "passkey", "enabled": true },
        { "kind": "password", "enabled": true },
    ] });

    let (status, _) = save(&round.t, &round.t.token, reordered).await;

    assert_eq!(status, StatusCode::NO_CONTENT);
    let (_, gate) = round.t.signed_out().get("/api/auth/config").await;
    let order: Vec<&str> = gate["signIn"]["methods"]
        .as_array()
        .unwrap()
        .iter()
        .map(|m| m["id"].as_str().unwrap())
        .collect();
    assert_eq!(order, ["p0", "passkey", "password"]);
}

#[tokio::test]
async fn a_provider_cannot_take_the_id_of_a_built_in_method() {
    let t = test_app();
    let idp = FakeProvider::start();
    let mut input = provider_input(&idp);

    for built_in in ["password", "passkey"] {
        input["id"] = json!(built_in);
        let (status, refused) = save(&t, &t.token, config_with(json!([input]))).await;
        assert_eq!(status, StatusCode::BAD_REQUEST);
        assert_eq!(refused["code"], json!("sso.providerInvalid"));
    }
}

#[tokio::test]
async fn an_admin_reads_the_address_a_provider_has_to_send_people_back_to() {
    let t = test_app_served_at(Some("https://films.example"), None);

    let (_, config) = t.owner().get("/api/admin/sign-in").await;

    let back = "https://films.example/api/auth/sso/callback";
    assert_eq!(config["redirectUris"], json!([back]));
}

#[tokio::test]
async fn the_settings_endpoint_cannot_write_the_sign_in_configuration() {
    let t = test_app();
    let forged = json!({ "signIn": { "methods": [{ "kind": "password", "enabled": false }] } });

    let (status, written) = t.owner().put("/api/admin/settings", forged).await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(written["updated"], json!([]));
    assert_eq!(enabled(&read(&t).await, "password"), json!(true));
}

#[tokio::test]
async fn a_provider_added_as_another_is_removed_takes_nothing_from_it() {
    let round = at_provider(|_| {});
    let mut public = provider_input(&round.idp);
    public["clientSecret"] = json!("");

    let (status, _) = save(&round.t, &round.t.token, config_with(json!([public]))).await;
    let config = read(&round.t).await;

    assert_eq!(status, StatusCode::NO_CONTENT);
    let provider = provider_of(&config);
    assert_eq!(provider["id"], json!("p1"));
    assert_eq!(provider["hasSecret"], json!(false));
    assert_eq!(provider["live"], json!(false));
}

async fn picture(t: &TestApp, uri: &str) -> (StatusCode, axum::http::HeaderMap, Vec<u8>) {
    use tower::ServiceExt;
    let request = axum::http::Request::builder()
        .uri(uri)
        .extension(axum::extract::ConnectInfo(std::net::SocketAddr::from((
            [127, 0, 0, 1],
            40000,
        ))))
        .body(axum::body::Body::empty())
        .unwrap();
    let response = t.app.clone().oneshot(request).await.unwrap();
    let (status, headers) = (response.status(), response.headers().clone());
    let bytes = axum::body::to_bytes(response.into_body(), usize::MAX)
        .await
        .unwrap();
    (status, headers, bytes.to_vec())
}

fn preset_of<'a>(config: &'a Value, id: &str) -> &'a Value {
    config["presets"]
        .as_array()
        .and_then(|all| all.iter().find(|p| p["id"] == id))
        .expect("the preset")
}

#[tokio::test]
async fn a_known_provider_wears_its_mark_and_an_unknown_one_has_none() {
    let round = at_provider(|p| p.preset = "keycloak".into());

    let (_, gate) = round.t.signed_out().get("/api/auth/config").await;
    let address = gate["signIn"]["methods"][2]["image"].as_str().unwrap();
    let (status, headers, bytes) = picture(&round.t, address).await;
    let (unknown, _, _) = picture(&round.t, "/api/auth/logos/keycloak/nope.svg").await;
    let (bare, _, _) = picture(&round.t, "/api/auth/logos/keycloak/mark").await;
    let (manifest, _, _) = picture(&round.t, "/api/auth/logos/keycloak/preset.json").await;
    let (_, png, drawn) = picture(&round.t, "/api/auth/logos/jumpcloud/mark.png").await;

    assert!(address.starts_with("/api/auth/logos/keycloak/mark.svg?v="));
    assert_eq!(status, StatusCode::OK);
    assert_eq!(headers["content-type"], "image/svg+xml");
    assert!(
        headers["content-security-policy"]
            .to_str()
            .unwrap()
            .contains("default-src 'none'")
    );
    assert!(String::from_utf8_lossy(&bytes).contains("<svg"));
    assert_eq!(unknown, StatusCode::NOT_FOUND);
    assert_eq!(bare, StatusCode::NOT_FOUND);
    assert_eq!(manifest, StatusCode::NOT_FOUND);
    assert_eq!(png["content-type"], "image/png");
    assert!(drawn.starts_with(b"\x89PNG"));
    let plain = at_provider(|_| {});
    let (_, gate) = plain.t.signed_out().get("/api/auth/config").await;
    assert_eq!(gate["signIn"]["methods"][2].get("image"), None);
}

#[tokio::test]
async fn a_button_is_painted_the_way_its_providers_owner_asks() {
    let round = at_provider(|p| p.preset = "google".into());

    let (_, gate) = round.t.signed_out().get("/api/auth/config").await;
    let config = read(&round.t).await;

    let brand = &gate["signIn"]["methods"][2]["brand"];
    assert_eq!(brand["dark"]["fill"], json!("#131314"));
    assert_eq!(brand["dark"]["stroke"], json!("#8e918f"));
    assert_eq!(brand["light"]["ink"], json!("#1f1f1f"));
    assert!(
        brand["dark"]["logo"]
            .as_str()
            .unwrap()
            .starts_with("/api/auth/logos/google/dark.png?v=")
    );
    assert!(
        brand["light"]["logo"]
            .as_str()
            .unwrap()
            .starts_with("/api/auth/logos/google/light.png?v=")
    );
    assert_eq!(preset_of(&config, "google")["brand"], *brand);
    assert_eq!(preset_of(&config, "pocket-id").get("brand"), None);
    let plain = at_provider(|_| {});
    let (_, gate) = plain.t.signed_out().get("/api/auth/config").await;
    assert_eq!(gate["signIn"]["methods"][2].get("brand"), None);
}

#[tokio::test]
async fn a_brand_with_a_white_mark_wears_it_on_its_colour() {
    let round = at_provider(|p| p.preset = "authentik".into());

    let (_, gate) = round.t.signed_out().get("/api/auth/config").await;
    let look = &gate["signIn"]["methods"][2]["brand"]["dark"];
    let (status, _, _) = picture(&round.t, look["logo"].as_str().unwrap()).await;

    assert_eq!(look["fill"], json!("#fd4b2d"));
    assert_eq!(look.get("stroke"), None);
    assert!(
        look["logo"]
            .as_str()
            .unwrap()
            .starts_with("/api/auth/logos/authentik/white.svg?v=")
    );
    assert_eq!(status, StatusCode::OK);
}

#[tokio::test]
async fn a_preset_says_what_its_form_starts_with_and_where_to_set_it_up() {
    let t = test_app();

    let config = read(&t).await;

    let google = preset_of(&config, "google");
    assert_eq!(google["name"], json!("Google"));
    assert_eq!(google["issuer"], json!("https://accounts.google.com"));
    assert_eq!(google["groupClaim"], json!("groups"));
    assert!(
        google["console"]
            .as_str()
            .unwrap()
            .starts_with("https://console.cloud.google.com/")
    );
    assert!(
        google["docs"]
            .as_str()
            .unwrap()
            .starts_with("https://developers.google.com/")
    );
    assert_eq!(preset_of(&config, "entra")["label"], json!("Microsoft"));
    assert_eq!(
        preset_of(&config, "gitlab")["groupClaim"],
        json!("groups_direct")
    );
    assert_eq!(preset_of(&config, "keycloak").get("console"), None);
}

#[tokio::test]
async fn a_colour_sent_with_a_provider_is_not_kept() {
    let t = test_app();
    let idp = FakeProvider::start();
    let mut input = provider_input(&idp);
    input["color"] = json!("#ff00ff");

    let (saved, _) = save(&t, &t.token, config_with(json!([input]))).await;
    let config = read(&t).await;

    assert_eq!(saved, StatusCode::NO_CONTENT);
    assert_eq!(provider_of(&config).get("color"), None);
}
