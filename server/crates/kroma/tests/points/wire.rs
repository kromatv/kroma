use kroma::points::{
    ConnectAsk, Connected, FlowRoute, NetworkEndpoint, NotStarted, PolicyVerdict, SearchNow, Survey,
};
use serde_json::json;

#[test]
fn a_missing_or_null_field_reads_as_its_default() {
    let answer = json!({ "libraries": null, "counts": { "titles": null } });

    let survey: Survey = serde_json::from_value(answer).unwrap();

    assert_eq!(survey, Survey::default());
}

#[test]
fn an_unknown_key_is_ignored_at_every_depth() {
    let answer = json!({ "started": true, "later": 1, "reason": "busy" });

    let started: SearchNow = serde_json::from_value(answer).unwrap();

    assert_eq!(
        started,
        SearchNow {
            started: true,
            reason: Some(NotStarted::Busy),
            units: None
        }
    );
}

#[test]
fn an_unknown_enum_value_reads_as_the_enums_other() {
    let route: FlowRoute = serde_json::from_value(json!("tunnelled")).unwrap();

    assert_eq!(route, FlowRoute::Direct);
}

#[test]
fn an_unknown_tag_reads_as_the_unions_other() {
    let verdict: PolicyVerdict =
        serde_json::from_value(json!({ "verdict": "delay", "ms": 3 })).unwrap();

    assert_eq!(verdict, PolicyVerdict::Unknown);
}

#[test]
fn a_tagged_variant_reads_its_fields_leniently() {
    let connected: Connected =
        serde_json::from_value(json!({ "status": "pending", "url": null })).unwrap();

    assert_eq!(
        connected,
        Connected::Pending {
            pending: String::new(),
            url: String::new(),
            expires_at: None
        }
    );
}

#[test]
fn a_field_omitted_when_none_or_empty_is_left_out_and_camel_case_keys_keep_their_wire_name() {
    let ask = ConnectAsk::default();
    let started = SearchNow {
        started: true,
        ..SearchNow::default()
    };

    let written = (
        serde_json::to_value(ask).unwrap(),
        serde_json::to_value(started).unwrap(),
    );

    assert_eq!(written, (json!({}), json!({ "started": true })));
}

#[test]
fn a_secret_never_reaches_debug() {
    let endpoint = NetworkEndpoint {
        address: "10.0.0.1:1080".into(),
        password: Some("hunter2".into()),
        ..NetworkEndpoint::default()
    };

    let printed = format!("{endpoint:?}");

    assert!(
        printed.contains("10.0.0.1:1080") && !printed.contains("hunter2"),
        "{printed}"
    );
}
