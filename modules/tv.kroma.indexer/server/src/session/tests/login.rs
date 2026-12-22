use super::fake_tracker::FakeTracker;

const TESTED: &str = "\
settings:
  - {name: username, type: text, label: Username}
login:
  method: post
  path: /login
  submitpath: /takelogin
  inputs: {user: '{{ .Config.username }}'}
  error:
    - {selector: p.refused}
    - {selector: p.banned, message: {text: ' banned for good '}}
    - {message: {text: never shown}}
  test: {path: /me, selector: a.logout}
search: {rows: {selector: tr}}
";

const UNTESTED: &str = "\
settings:
  - {name: username, type: text, label: Username}
login:
  method: getpost
  path: /login
  inputs: {user: '{{ .Config.username }}'}
search: {rows: {selector: tr}}
";

#[test]
#[cfg_attr(
    target_family = "wasm",
    ignore = "binds a test server, and a component holds no socket"
)]
fn a_session_the_test_page_accepts_is_not_logged_in_again() {
    let tracker = FakeTracker::serving(&[("GET /me", "<a class=logout>bye</a>")]);
    let (session, _dir) = tracker.session(TESTED);

    let tested = session.test();

    assert_eq!(tested.unwrap(), "Demo");
    assert_eq!(tracker.asked(), ["GET /me"]);
}

#[test]
#[cfg_attr(
    target_family = "wasm",
    ignore = "binds a test server, and a component holds no socket"
)]
fn a_login_the_test_page_still_refuses_is_an_error() {
    let tracker = FakeTracker::serving(&[("GET /me", "<a class=login>hi</a>")]);
    let (session, _dir) = tracker.session(TESTED);

    let refused = session.test().unwrap_err().to_string();

    assert_eq!(
        refused,
        "login appeared to succeed but the test check failed"
    );
    assert_eq!(
        tracker.asked(),
        ["GET /me", "POST /takelogin user=alice", "GET /me"]
    );
}

#[test]
#[cfg_attr(
    target_family = "wasm",
    ignore = "binds a test server, and a component holds no socket"
)]
fn a_test_with_no_selector_takes_any_page_as_logged_in() {
    let tracker = FakeTracker::serving(&[]);
    let (session, _dir) =
        tracker.session("login: {path: /login, test: {path: /me}}\nsearch: {rows: {selector: tr}}");

    let tested = session.test();

    assert!(tested.is_ok(), "{tested:?}");
    assert_eq!(tracker.asked(), ["GET /me"]);
}

#[test]
#[cfg_attr(
    target_family = "wasm",
    ignore = "binds a test server, and a component holds no socket"
)]
fn an_error_on_the_answer_is_what_the_login_failed_with() {
    let tracker =
        FakeTracker::serving(&[("POST /takelogin", "<p class=refused> wrong  password </p>")]);
    let (session, _dir) = tracker.session(TESTED);

    let refused = session.test().unwrap_err().to_string();

    assert_eq!(refused, "login failed: wrong password");
}

#[test]
#[cfg_attr(
    target_family = "wasm",
    ignore = "binds a test server, and a component holds no socket"
)]
fn an_error_that_carries_its_own_message_shows_that_one() {
    let tracker = FakeTracker::serving(&[("POST /takelogin", "<p class=banned>x</p>")]);
    let (session, _dir) = tracker.session(TESTED);

    let refused = session.test().unwrap_err().to_string();

    assert_eq!(refused, "login failed: banned for good");
}

#[test]
#[cfg_attr(
    target_family = "wasm",
    ignore = "binds a test server, and a component holds no socket"
)]
fn a_login_without_a_test_is_done_once_until_it_is_forgotten() {
    let tracker = FakeTracker::serving(&[]);
    let (session, _dir) = tracker.session(UNTESTED);

    session.ensure_login().unwrap();
    session.ensure_login().unwrap();
    session.invalidate_login();
    session.ensure_login().unwrap();

    assert_eq!(tracker.asked(), ["POST /login user=alice"; 2]);
}

#[test]
#[cfg_attr(
    target_family = "wasm",
    ignore = "binds a test server, and a component holds no socket"
)]
fn a_get_login_sends_its_inputs_in_the_query() {
    let tracker = FakeTracker::serving(&[("GET /login?user=bob", "<p class=no>No</p>")]);
    let (session, _dir) = tracker.session(
        "login: {method: get, path: /login, inputs: {user: bob}, error: [{selector: p.no}]}\n\
         search: {rows: {selector: tr}}",
    );

    let refused = session.test().unwrap_err().to_string();

    assert_eq!(refused, "login failed: No");
    assert_eq!(tracker.asked(), ["GET /login?user=bob"]);
}

#[test]
#[cfg_attr(
    target_family = "wasm",
    ignore = "binds a test server, and a component holds no socket"
)]
fn a_form_login_fills_the_form_of_the_page_and_sends_it_where_the_form_says() {
    let tracker = FakeTracker::serving(&[(
        "GET /login",
        "<form action='/enter'><input name=csrf value=tok></form>",
    )]);
    let (session, _dir) = tracker
        .session("login: {path: /login, inputs: {user: bob}}\nsearch: {rows: {selector: tr}}");

    session.ensure_login().unwrap();

    assert_eq!(
        tracker.asked(),
        ["GET /login", "POST /enter csrf=tok&user=bob"]
    );
}

#[test]
#[cfg_attr(
    target_family = "wasm",
    ignore = "binds a test server, and a component holds no socket"
)]
fn a_form_with_no_action_is_sent_to_its_own_page() {
    let tracker = FakeTracker::serving(&[("GET /login", "<form></form>")]);
    let (session, _dir) = tracker
        .session("login: {path: /login, inputs: {user: bob}}\nsearch: {rows: {selector: tr}}");

    session.ensure_login().unwrap();

    assert_eq!(tracker.asked(), ["GET /login", "POST /login user=bob"]);
}

#[test]
#[cfg_attr(
    target_family = "wasm",
    ignore = "binds a test server, and a component holds no socket"
)]
fn a_form_that_sends_the_account_to_another_site_is_not_filled() {
    let tracker = FakeTracker::serving(&[(
        "GET /login",
        "<form action='https://elsewhere.test/enter'></form>",
    )]);
    let (session, _dir) = tracker
        .session("login: {path: /login, inputs: {user: bob}}\nsearch: {rows: {selector: tr}}");

    let refused = session.ensure_login().unwrap_err().to_string();

    assert_eq!(
        refused,
        "the login form sends the account to https://elsewhere.test/enter, \
         off the indexer's own site"
    );
    assert_eq!(tracker.asked(), ["GET /login"]);
}

fn cookie_sent_after(login: &str) -> Vec<String> {
    let tracker = FakeTracker::serving(&[]);
    let (session, _dir) = tracker.session(&format!(
        "settings: [{{name: cookie, type: text, label: Cookie}}]\n\
         login: {{method: cookie, {login}}}\n\
         search: {{rows: {{selector: tr}}}}"
    ));

    session.ensure_login().unwrap();
    session
        .fetch_torrent(&format!("{}dl", tracker.base))
        .unwrap();

    tracker.asked()
}

#[test]
#[cfg_attr(
    target_family = "wasm",
    ignore = "binds a test server, and a component holds no socket"
)]
fn a_pasted_cookie_goes_with_every_request_and_asks_the_tracker_nothing() {
    let asked = cookie_sent_after("inputs: {cookie: '{{ .Config.cookie }}'}, cookies: [sid=other]");

    assert_eq!(asked, ["GET /dl  sid=pasted"]);
}

#[test]
#[cfg_attr(
    target_family = "wasm",
    ignore = "binds a test server, and a component holds no socket"
)]
fn a_cookie_login_with_no_input_sends_the_definitions_first_cookie() {
    let asked = cookie_sent_after("cookies: [sid=first, sid=second]");

    assert_eq!(asked, ["GET /dl  sid=first"]);
}
