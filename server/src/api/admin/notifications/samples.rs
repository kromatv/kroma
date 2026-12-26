//! The sample of each event the core can send: what the composer previews and
//! what a named send is rendered from.

use crate::model::{
    ActionKind, ActionSpec, ActionStyle, ActionVerb, NotificationCategory, NotificationEvent,
    NotificationSpec, PushCategory,
};

const REQUEST_QUEUE: &str = "/admin/monitoring?tab=requests";

const FILM: &str = "Sample Film";

// The message keys of the real one. Its buttons are links, so a preview never posts to a request
// that does not exist.
pub(super) fn sample(event: NotificationEvent, admin: &str) -> NotificationSpec {
    match event.category() {
        NotificationCategory::Requests => of_requests(event, admin),
        NotificationCategory::Media => of_media(event),
        NotificationCategory::Reports => of_reports(event, admin),
        NotificationCategory::Downloads => of_downloads(event),
        NotificationCategory::System => of_the_system(event),
    }
}

fn of_requests(event: NotificationEvent, admin: &str) -> NotificationSpec {
    let about = keyed(event).param("title", FILM);
    match event {
        NotificationEvent::RequestSubmitted => about
            .param("user", admin)
            .link(REQUEST_QUEUE)
            .push_category(PushCategory::RequestReview)
            .action(review(REQUEST_QUEUE)),
        NotificationEvent::RequestDenied => about.param("note", "Sample reason").link("/requests"),
        NotificationEvent::RequestAvailable => about
            .link("/")
            .push_category(PushCategory::MediaAvailable)
            .action(link_action("watch", "notifications.action.watch", "/")),
        _ => about.link("/requests"),
    }
}

fn of_media(event: NotificationEvent) -> NotificationSpec {
    let about = keyed(event).link("/");
    match event {
        NotificationEvent::MediaAdded => about.param("count", "3"),
        NotificationEvent::MediaEpisode => about
            .param("title", "Sample Show")
            .param("episode", "S01E01"),
        NotificationEvent::TogetherInvited => about
            .param("name", "Léa")
            .action(ActionSpec::says(ActionVerb::Join, "/")),
        _ => about.param("title", FILM),
    }
}

fn of_reports(event: NotificationEvent, admin: &str) -> NotificationSpec {
    let about = keyed(event).param("title", FILM);
    match event {
        NotificationEvent::ReportSubmitted => about
            .param("user", admin)
            .link("/admin/reports")
            .action(review("/admin/reports")),
        _ => about,
    }
}

fn of_downloads(event: NotificationEvent) -> NotificationSpec {
    let failed = event == NotificationEvent::DownloadFailed;
    keyed(event)
        .param("title", FILM)
        .link(if failed { "/admin/jobs" } else { "/" })
}

fn of_the_system(event: NotificationEvent) -> NotificationSpec {
    match event {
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
            .action(review("/admin/users")),
        // The push self-check's own wording, so "does push work" can be asked
        // from here too and not only from a viewer's own settings.
        NotificationEvent::SystemTest => {
            NotificationSpec::new(event, "notifications.test.title", "notifications.test.body")
        }
        // Nothing canned to show: a custom notification is whatever the composer
        // typed, so the bench's preset for it is an empty one.
        _ => NotificationSpec::custom(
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

fn review(href: &str) -> ActionSpec {
    link_action("review", "notifications.action.review", href)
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
