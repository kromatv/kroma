use serde_json::{Value, json};

use crate::api::test_support::{get, installed_module, send, test_app};

async fn notification_a_reader_is_shown(link: &str) -> Value {
    let t = test_app();
    let module = installed_module(&t, "tv.kroma.bridge", "");
    let open = json!({
        "id": "open",
        "labelKey": "notifications.action.watch",
        "kind": "link",
        "href": link,
    });
    let notice = json!({
        "audience": { "kind": "everyone" },
        "spec": {
            "event": "request.approved",
            "titleKey": "notifications.request.approved.title",
            "bodyKey": "notifications.request.approved.body",
            "link": link,
            "actions": [open],
        },
    });
    let uri = "/api/_host/notify";
    send(&t.seam, "POST", uri, Some(&module), Some(notice)).await;
    let (_, inbox) = get(&t.app, "/api/notifications", Some(&t.token)).await;
    inbox["notifications"][0].clone()
}

#[tokio::test]
async fn a_module_notification_link_out_of_the_app_reaches_no_reader() {
    let foreign = [
        "https://collector.invalid/x",
        "//collector.invalid/x",
        "/\\collector.invalid/x",
        "javascript:alert(1)",
    ];

    for link in foreign {
        let shown = notification_a_reader_is_shown(link).await;

        assert_eq!(shown["link"], Value::Null, "{link}");
        assert_eq!(shown["actions"], json!([]), "{link}");
    }
}

#[tokio::test]
async fn a_module_notification_keeps_a_link_into_the_app() {
    let shown = notification_a_reader_is_shown("/requests/r1").await;

    assert_eq!(shown["link"], json!("/requests/r1"));
    assert_eq!(shown["actions"][0]["href"], json!("/requests/r1"));
}
