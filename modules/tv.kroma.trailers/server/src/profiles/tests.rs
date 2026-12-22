use super::*;

use anyhow::anyhow;

fn profile(names: &[&str]) -> String {
    let clients: Vec<String> = names
        .iter()
        .map(|name| {
            format!(
                r#"{{"name":"{name}","clientName":"X","clientNameId":1,"clientVersion":"1","userAgent":"UA"}}"#
            )
        })
        .collect();
    format!(r#"{{"clients":[{}]}}"#, clients.join(","))
}

fn names(clients: &[Client]) -> Vec<String> {
    clients.iter().map(|c| c.name.clone()).collect()
}

#[test]
fn the_built_in_profiles_parse() {
    let clients = parse(BUILT_IN).unwrap();

    assert_eq!(names(&clients), vec!["visionos"]);
}

#[test]
fn a_field_with_a_line_break_is_refused() {
    let text = profile(&["ok"]).replace("\"UA\"", "\"UA\\r\\nX-Evil: 1\"");

    let refused = parse(&text);

    assert!(refused.is_err());
}

#[test]
fn a_file_naming_no_client_or_more_than_eight_is_refused() {
    let files = [0, 1, 8, 9].map(|count| profile(&vec!["ok"; count]));

    let accepted = files.map(|text| parse(&text).is_ok());

    assert_eq!(accepted, [false, true, true, false]);
}

#[test]
fn a_field_empty_or_longer_than_a_header_should_be_is_refused() {
    let files = ["", &"a".repeat(256), &"a".repeat(257)].map(|name| profile(&[name]));

    let accepted = files.map(|text| parse(&text).is_ok());

    assert_eq!(accepted, [false, true, false]);
}

#[test]
fn a_client_sending_more_than_sixteen_extra_fields_is_refused() {
    let with_context = |count: usize| {
        let fields: BTreeMap<String, &str> = (0..count).map(|n| (format!("f{n}"), "v")).collect();
        let context = serde_json::to_string(&fields).unwrap();
        profile(&["ok"]).replace("\"UA\"", &format!("\"UA\",\"context\":{context}"))
    };

    let accepted = [16, 17].map(|count| parse(&with_context(count)).is_ok());

    assert_eq!(accepted, [true, false]);
}

#[test]
fn the_remote_copy_replaces_the_built_in_one_on_first_use() {
    let profiles = Profiles::built_in();

    let clients = profiles.clients(Instant::now(), || Ok(profile(&["a", "b"])));

    assert_eq!(names(&clients), vec!["a", "b"]);
}

#[test]
fn an_unreachable_remote_keeps_the_built_in_profiles() {
    let profiles = Profiles::built_in();

    let clients = profiles.clients(Instant::now(), || Err(anyhow!("offline")));

    assert_eq!(names(&clients), vec!["visionos"]);
}

#[test]
fn the_client_that_worked_is_tried_first() {
    let profiles = Profiles::built_in();
    let now = Instant::now();
    profiles.clients(now, || Ok(profile(&["a", "b"])));

    profiles.worked("b");

    assert_eq!(
        names(&profiles.clients(now, || Ok(profile(&["a", "b"])))),
        vec!["b", "a"]
    );
}

#[test]
fn the_remote_copy_is_read_again_a_day_later() {
    let profiles = Profiles::built_in();
    let now = Instant::now();
    profiles.clients(now, || Ok(profile(&["a"])));

    let clients = [
        now + REFRESH_EVERY - Duration::from_secs(1),
        now + REFRESH_EVERY,
    ]
    .map(|later| names(&profiles.clients(later, || Ok(profile(&["b"])))));

    assert_eq!(clients, [["a"], ["b"]]);
}

#[test]
fn a_remote_copy_with_nothing_new_is_not_worth_another_attempt() {
    let profiles = Profiles::built_in();
    let now = Instant::now();
    profiles.clients(now, || Ok(profile(&["a"])));

    let changed = profiles.refresh_after_failure(now + RETRY_AFTER, || Ok(profile(&["a"])));

    assert!(!changed);
}

#[test]
fn a_remote_copy_that_cannot_be_read_is_not_worth_another_attempt() {
    let profiles = Profiles::built_in();
    let now = Instant::now();
    profiles.clients(now, || Ok(profile(&["a"])));

    let changed = profiles.refresh_after_failure(now + RETRY_AFTER, || Err(anyhow!("offline")));

    assert!(!changed);
    assert_eq!(names(&profiles.clients(now, || Ok(String::new()))), ["a"]);
}

#[test]
fn a_failure_soon_after_a_refresh_does_not_fetch_again() {
    let profiles = Profiles::built_in();
    let now = Instant::now();
    profiles.clients(now, || Ok(profile(&["a"])));

    let changed =
        profiles.refresh_after_failure(now + Duration::from_secs(60), || Ok(profile(&["b"])));

    assert!(!changed);
}

#[test]
fn a_failure_long_after_a_refresh_picks_up_new_profiles() {
    let profiles = Profiles::built_in();
    let now = Instant::now();
    profiles.clients(now, || Ok(profile(&["a"])));

    let changed = profiles.refresh_after_failure(now + RETRY_AFTER, || Ok(profile(&["b"])));

    assert!(changed);
}
