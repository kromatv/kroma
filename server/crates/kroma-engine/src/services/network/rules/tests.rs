use serde_json::json;

use super::*;

fn one_rule(rule: Value) -> Result<NetworkRules, RulesError> {
    let rules: NetworkRules =
        serde_json::from_value(json!({ "defaultAction": "allow", "rules": [rule] })).unwrap();
    rules.validated()
}

fn rule_with(fields: Value) -> Value {
    let mut rule = json!({
        "id": "r", "caller": null, "purpose": null, "host": null, "action": "block", "note": null
    });
    for (name, value) in fields.as_object().unwrap() {
        rule[name] = value.clone();
    }
    rule
}

fn refused(fields: Value) -> RulesError {
    one_rule(rule_with(fields)).unwrap_err()
}

#[test]
fn a_valid_rule_is_kept_with_its_host_lowercased() {
    let rules = one_rule(json!({
        "id": "vpn-peers", "caller": "tv.kroma.torrents", "purpose": "peers-announce",
        "host": " *.Tracker.Example. ", "action": "vpn", "note": "Par le VPN"
    }))
    .unwrap();

    assert_eq!(rules.rules[0].host.as_deref(), Some("*.tracker.example"));
    assert_eq!(rules.rules[0].action, Action::Network("vpn".to_string()));
}

#[test]
fn each_malformed_field_is_refused_with_its_own_code() {
    let cases = [
        (json!({ "id": "" }), "invalid_rule_id"),
        (json!({ "id": "a b" }), "invalid_rule_id"),
        (json!({ "id": "a.b" }), "invalid_rule_id"),
        (json!({ "caller": "tv/kroma" }), "invalid_caller"),
        (json!({ "purpose": "two words" }), "invalid_purpose"),
        (json!({ "host": "*." }), "invalid_host"),
        (json!({ "host": "a/b" }), "invalid_host"),
        (json!({ "host": "a.*.b" }), "invalid_host"),
        (json!({ "host": ".example" }), "invalid_host"),
        (json!({ "host": "a_b" }), "invalid_host"),
        (json!({ "address": "10.0.0.0" }), "invalid_address"),
        (json!({ "address": "10.0.0.0/99" }), "invalid_address"),
        (json!({ "address": "fd00::/129" }), "invalid_address"),
        (json!({ "action": "a b" }), "invalid_network"),
        (json!({ "action": "a.b" }), "invalid_network"),
    ];

    for (fields, code) in cases {
        assert_eq!(refused(fields.clone()).code(), code, "{fields}");
    }
}

#[test]
fn a_field_is_kept_at_its_longest_and_refused_one_character_past_it() {
    for (field, longest, code) in [
        ("id", 64, "invalid_rule_id"),
        ("caller", 128, "invalid_caller"),
        ("purpose", 64, "invalid_purpose"),
        ("host", 253, "invalid_host"),
        ("action", 64, "invalid_network"),
        ("note", 500, "invalid_note"),
    ] {
        let kept = one_rule(rule_with(json!({ field: "x".repeat(longest) })));

        assert!(kept.is_ok(), "{field}");
        assert_eq!(
            refused(json!({ field: "x".repeat(longest + 1) })).code(),
            code
        );
    }
}

#[test]
fn a_note_is_counted_in_characters_and_may_hold_any() {
    let kept = one_rule(rule_with(json!({ "note": "é".repeat(500) })));

    assert!(kept.is_ok());
}

#[test]
fn a_rule_may_use_the_punctuation_its_fields_are_written_with() {
    let kept = one_rule(rule_with(json!({
        "id": "a-b_c", "caller": "tv.kroma.x-y_z", "purpose": "a.b-c_d", "host": "fd00::1-a.b",
        "address": "fd00::/128", "action": "vpn-a_b"
    })));

    assert!(kept.is_ok(), "{kept:?}");
}

#[test]
fn a_refusal_names_what_was_wrong() {
    let named = |refusal: RulesError| refusal.to_string();

    assert_eq!(
        named(refused(json!({ "id": "a b" }))),
        r#"invalid rule id: "a b""#
    );
    assert_eq!(
        named(refused(json!({ "caller": "/" }))),
        r#"invalid caller: "/""#
    );
    assert_eq!(
        named(refused(json!({ "purpose": "/" }))),
        r#"invalid purpose: "/""#
    );
    assert_eq!(
        named(refused(json!({ "host": "/" }))),
        r#"invalid host: "/""#
    );
    assert_eq!(
        named(refused(json!({ "address": "/" }))),
        r#"invalid address range: "/""#
    );
    assert_eq!(
        named(refused(json!({ "action": "/" }))),
        r#"invalid network name: "/""#
    );
    assert_eq!(
        named(refused(json!({ "note": "x".repeat(501) }))),
        "a note is at most 500 characters"
    );
    assert_eq!(named(RulesError::TooManyRules), "at most 200 rules");
    assert_eq!(
        named(RulesError::DuplicateId("r".into())),
        r#"two rules share the id "r""#
    );
}

#[test]
fn two_rules_cannot_share_an_id() {
    let rule = rule_with(json!({}));
    let rules: NetworkRules =
        serde_json::from_value(json!({ "defaultAction": "block", "rules": [rule, rule] })).unwrap();

    let refused = rules.validated().unwrap_err();

    assert_eq!(refused.code(), "duplicate_rule_id");
}

#[test]
fn more_rules_than_the_cap_are_refused() {
    let rule = |i: usize| Rule {
        id: format!("r{i}"),
        caller: None,
        purpose: None,
        host: None,
        port: None,
        address: None,
        action: Action::Block,
        note: None,
    };
    let rules = NetworkRules {
        default_action: DefaultAction::Allow,
        rules: (0..=MAX_RULES).map(rule).collect(),
    };

    let refused = rules.validated().unwrap_err();

    assert_eq!(refused, RulesError::TooManyRules);
    assert_eq!(refused.code(), "too_many_rules");
}

#[test]
fn an_unknown_default_action_or_field_does_not_parse() {
    for body in [
        json!({ "defaultAction": "maybe", "rules": [] }),
        json!({ "defaultAction": "allow", "rules": [], "extra": 1 }),
    ] {
        assert!(
            serde_json::from_value::<NetworkRules>(body.clone()).is_err(),
            "{body}"
        );
    }
}

#[test]
fn a_stored_value_that_is_missing_or_invalid_reads_as_the_defaults() {
    for stored in [
        Value::Null,
        json!({ "defaultAction": "block" }),
        json!("garbage"),
    ] {
        assert_eq!(
            NetworkRules::from_setting(stored.clone()),
            NetworkRules::default(),
            "{stored}"
        );
    }
}

#[test]
fn an_action_is_direct_block_or_the_name_of_a_network() {
    for (word, action) in [
        ("direct", Action::Direct),
        ("block", Action::Block),
        ("vpn-ch", Action::Network("vpn-ch".to_string())),
    ] {
        let rules = one_rule(rule_with(json!({ "action": word }))).unwrap();

        assert_eq!(rules.rules[0].action, action);
        assert_eq!(serde_json::to_value(&action).unwrap(), json!(word));
    }
}
