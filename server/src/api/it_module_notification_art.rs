use serde_json::{Value, json};

use crate::api::test_support::{installed_module, test_app};

async fn image_a_reader_is_shown(image: &str) -> Value {
    let t = test_app();
    let module = installed_module(&t, "tv.kroma.bridge", "");
    let notice = json!({
        "audience": { "kind": "everyone" },
        "spec": {
            "event": "request.approved",
            "titleKey": "notifications.request.approved.title",
            "bodyKey": "notifications.request.approved.body",
            "imageUrl": image,
        },
    });
    t.module(&module).post("/api/_host/notify", notice).await;
    let (_, inbox) = t.owner().get("/api/notifications").await;
    inbox["notifications"][0]["imageUrl"].clone()
}

#[tokio::test]
async fn a_module_notification_image_on_another_host_reaches_no_reader() {
    let foreign = [
        "https://collector.invalid/p.png?probe=1",
        "//collector.invalid/p.png",
        "data:image/png;base64,AAAA",
    ];

    for image in foreign {
        let shown = image_a_reader_is_shown(image).await;

        assert_eq!(shown, Value::Null, "{image}");
    }
}

#[tokio::test]
async fn a_module_notification_keeps_an_image_this_server_serves() {
    let own = image_a_reader_is_shown("/api/images/notif-abc-w1280.webp").await;
    let poster = image_a_reader_is_shown("https://image.tmdb.org/t/p/w342/abc.jpg").await;

    assert_eq!(own, json!("/api/images/notif-abc-w1280.webp"));
    assert_ne!(poster, Value::Null);
}
