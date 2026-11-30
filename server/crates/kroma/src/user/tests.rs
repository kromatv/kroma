use kroma_module_wire::Permission;

use super::User;

fn holding(permissions: &[&str]) -> User {
    User(
        serde_json::from_value(serde_json::json!({
            "id": "ana",
            "email": "ana@example.org",
            "username": "ana",
            "permissions": permissions,
            "libraries": null,
            "createdAt": "2026-01-01T00:00:00Z",
            "hasPin": false,
        }))
        .unwrap(),
    )
}

#[test]
fn an_account_holding_the_permission_passes_the_check() {
    let user = holding(&["settings.manage"]);

    let checked = user.require(Permission::SettingsManage);

    assert!(checked.is_ok());
}

#[test]
fn the_host_s_account_comes_back_whole() {
    let user = holding(&["playback"]);

    let account = user.into_inner();

    assert_eq!(
        (account.username, account.permissions),
        ("ana".to_owned(), vec![Permission::Playback])
    );
}
