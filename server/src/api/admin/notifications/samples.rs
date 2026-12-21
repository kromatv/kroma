//! The sample of each event the core can send: what the composer previews and
//! what a named send is rendered from.

use crate::model::{
    ActionKind, ActionSpec, ActionStyle, ActionVerb, NotificationCategory, NotificationEvent,
    NotificationSpec, PushCategory,
};

const REQUEST_QUEUE: &str = "/admin/monitoring?tab=requests";

// Uses the same message keys a real producer would, so what lands in the bell
// matches the real thing. Buttons are always LINKS here, even where the real
// notification carries an API action, so a preview never POSTs to a request
// that doesn't exist.
pub(super) fn sample(event: NotificationEvent, admin: &str) -> NotificationSpec {
    let film = "Sample Film";
    match event {
        NotificationEvent::RequestSubmitted => keyed(event)
            .param("title", film)
            .param("user", admin)
            .link(REQUEST_QUEUE)
            .push_category(PushCategory::RequestReview)
            .action(link_action(
                "review",
                "notifications.action.review",
                REQUEST_QUEUE,
            )),
        NotificationEvent::RequestApproved => keyed(event).param("title", film).link("/requests"),
        NotificationEvent::RequestDenied => keyed(event)
            .param("title", film)
            .param("note", "Sample reason")
            .link("/requests"),
        NotificationEvent::RequestAvailable => keyed(event)
            .param("title", film)
            .link("/")
            .push_category(PushCategory::MediaAvailable)
            .action(link_action("watch", "notifications.action.watch", "/")),
        NotificationEvent::MediaAdded => keyed(event).param("count", "3").link("/"),
        NotificationEvent::MediaEpisode => keyed(event)
            .param("title", "Sample Show")
            .param("episode", "S01E01")
            .link("/"),
        NotificationEvent::TogetherInvited => keyed(event)
            .param("name", "Léa")
            .link("/")
            .action(ActionSpec::says(ActionVerb::Join, "/")),
        NotificationEvent::ReportSubmitted => keyed(event)
            .param("title", film)
            .param("user", admin)
            .link("/admin/reports")
            .action(link_action(
                "review",
                "notifications.action.review",
                "/admin/reports",
            )),
        NotificationEvent::ReportResolved | NotificationEvent::ReportDismissed => {
            keyed(event).param("title", film)
        }
        NotificationEvent::DownloadImported => keyed(event).param("title", film).link("/"),
        NotificationEvent::DownloadFailed => keyed(event).param("title", film).link("/admin/jobs"),
        NotificationEvent::SystemJobFailed => keyed(event)
            .param("job", "Library scan")
            .link("/admin/jobs"),
        NotificationEvent::SystemDiskLow => keyed(event)
            .param("free", "4 GB")
            .param("path", "/media")
            .link("/admin/storage"),
        NotificationEvent::SystemJoinRequested => keyed(event)
            .param("user", "Léa")
            .param("provider", "Authentik")
            .link("/admin/users")
            .action(link_action(
                "review",
                "notifications.action.review",
                "/admin/users",
            )),
        // The push self-check's own wording, so "does push work" can be asked
        // from here too and not only from a viewer's own settings.
        NotificationEvent::SystemTest => {
            NotificationSpec::new(event, "notifications.test.title", "notifications.test.body")
        }
        // Nothing canned to show: a custom notification is whatever the composer
        // typed, so the bench's preset for it is an empty one.
        NotificationEvent::Custom => NotificationSpec::custom(
            NotificationCategory::System,
            "Sample notification",
            "Whatever you type here is what people read.",
        ),
    }
}

fn keyed(event: NotificationEvent) -> NotificationSpec {
    let key = event.as_str();
    NotificationSpec::new(
        event,
        &format!("notifications.{key}.title"),
        &format!("notifications.{key}.body"),
    )
}

// A button that only navigates. See `sample` for why nothing here POSTs.
fn link_action(id: &str, label_key: &str, href: &str) -> ActionSpec {
    ActionSpec {
        id: id.into(),
        label_key: label_key.into(),
        kind: ActionKind::Link,
        href: href.into(),
        method: None,
        style: ActionStyle::Primary,
        verb: None,
    }
}
