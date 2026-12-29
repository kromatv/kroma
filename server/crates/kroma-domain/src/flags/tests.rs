use std::collections::BTreeMap;

use serde_json::json;

use super::*;
use crate::{LibraryScope, Permission};

const THE_CLIENTS_LIST: &str = concat!(
    env!("CARGO_MANIFEST_DIR"),
    "/../../../packages/client/src/api/flags/flags.json"
);

fn someone(id: &str, permissions: Vec<Permission>) -> User {
    User {
        id: id.into(),
        email: format!("{id}@kroma.test"),
        username: id.into(),
        avatar_url: None,
        language: None,
        audio_language: None,
        subtitle_language: None,
        permissions,
        libraries: LibraryScope::All,
        created_at: "2026-01-01T00:00:00Z".into(),
        has_pin: false,
    }
}

fn chosen(ids: &[&str]) -> Audience {
    Audience::Accounts {
        accounts: ids.iter().map(|id| (*id).to_string()).collect(),
    }
}

#[test]
fn the_clients_list_the_same_flags_at_the_same_stage() {
    let listed: BTreeMap<String, serde_json::Value> =
        serde_json::from_slice(&std::fs::read(THE_CLIENTS_LIST).unwrap()).unwrap();

    let declared: BTreeMap<String, serde_json::Value> = Flag::ALL
        .iter()
        .map(|flag| (flag.key().to_string(), json!(flag.stage())))
        .collect();

    assert_eq!(declared, listed);
}

#[test]
fn a_flag_is_found_by_its_key_and_an_unknown_key_names_none() {
    let found: Vec<_> = Flag::ALL
        .iter()
        .map(|flag| Flag::named(flag.key()))
        .collect();

    let every: Vec<_> = Flag::ALL.iter().copied().map(Some).collect();
    assert_eq!(found, every);
    assert_eq!(Flag::named("theOneFromLater"), None);
}

#[test]
fn an_audience_includes_the_accounts_it_names_and_no_other() {
    let owner = someone("owner", vec![Permission::SettingsManage]);
    let member = someone("member", vec![Permission::Playback]);

    let includes = |audience: Audience| [audience.includes(&owner), audience.includes(&member)];

    assert_eq!(includes(Audience::Everyone), [true, true]);
    assert_eq!(includes(Audience::Admins), [true, false]);
    assert_eq!(includes(chosen(&["member"])), [false, true]);
    assert_eq!(includes(Audience::Nobody), [false, false]);
}

#[test]
fn an_audience_is_written_with_its_accounts_only_when_it_names_some() {
    assert_eq!(json!(Audience::Admins), json!({ "to": "admins" }));
    assert_eq!(
        json!(chosen(&["b", "a"])),
        json!({ "to": "accounts", "accounts": ["a", "b"] })
    );
}
