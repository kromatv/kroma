//! What a module may point a reader's device at: every address a notification
//! carries stays on this server, because each reader's device follows or
//! fetches it.

use std::borrow::Cow;

use kroma_domain::{ActionKind, ActionSpec, NotificationSpec};

use super::art::is_servable;

/// `spec` without an image this server does not serve, a link that is not one
/// of the app's own paths, or a link action to anywhere else. Borrowed back
/// when it carries none.
pub fn confine(spec: &NotificationSpec) -> Cow<'_, NotificationSpec> {
    let image = spec.image_url.as_deref().is_none_or(is_servable);
    let link = spec.link.as_deref().is_none_or(is_app_path);
    if image && link && spec.actions.iter().all(stays_in_app) {
        return Cow::Borrowed(spec);
    }
    tracing::warn!(event = ?spec.event, "dropped a notification address off this server");
    Cow::Owned(NotificationSpec {
        image_url: spec.image_url.clone().filter(|url| is_servable(url)),
        link: spec.link.clone().filter(|href| is_app_path(href)),
        actions: spec
            .actions
            .iter()
            .filter(|a| stays_in_app(a))
            .cloned()
            .collect(),
        ..spec.clone()
    })
}

fn is_app_path(href: &str) -> bool {
    let after_root = href.strip_prefix('/');
    after_root.is_some_and(|rest| !rest.starts_with(['/', '\\']))
        && !href.chars().any(|c| c == '\\' || c.is_control())
}

fn stays_in_app(action: &ActionSpec) -> bool {
    action.kind != ActionKind::Link || is_app_path(&action.href)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_a_path_in_the_app_is_a_place_to_send_a_reader() {
        let inside = ["/requests/r1", "/movies/ab12?play=1", "/"];
        let outside = [
            "https://collector.invalid/x",
            "//collector.invalid/x",
            "/\\collector.invalid/x",
            "/\t/collector.invalid/x",
            "javascript:alert(1)",
            "requests/r1",
            "",
        ];

        let kept: Vec<bool> = inside.iter().map(|href| is_app_path(href)).collect();
        let dropped: Vec<bool> = outside.iter().map(|href| is_app_path(href)).collect();

        assert_eq!(kept, [true; 3]);
        assert_eq!(dropped, [false; 7]);
    }
}
