//! What a finished download tells the people who run the library.

use kroma::domain::Permission;
use kroma::host::{ActionSpec, ActionVerb, Audience, NotificationSpec, NotificationSubject};

use crate::db::DownloadRow;
use crate::downloads::about::About;

pub(super) const COMPLETED: &str = "tv.kroma.torrents/download.completed";

const SUBJECT: &str = "tv.kroma.torrents/download";

const DOWNLOADS_PAGE: &str = "/admin/downloads";

pub(super) fn audience() -> Audience {
    Audience::permission(Permission::LibraryManage)
}

pub(super) fn completed(row: &DownloadRow, about: &About) -> NotificationSpec {
    let spec = NotificationSpec::declared(COMPLETED)
        .param("title", &about.title)
        .subject(NotificationSubject::new(SUBJECT, &row.id))
        .dedupe_key(format!("{COMPLETED}:{}", row.id))
        .link(DOWNLOADS_PAGE)
        .image(about.poster_url.clone());
    match about.page(&row.kind) {
        Some(page) => spec.action(ActionSpec::says(ActionVerb::Watch, page)),
        None => spec,
    }
}

#[cfg(test)]
mod tests {
    use kroma_module_sdk::ModuleManifest;

    use super::*;
    use crate::db::test_support::download;

    const MANIFEST: &str = include_str!("../../../../module.json");
    const EN: &str = include_str!("../../../../locales/en.json");
    const FR: &str = include_str!("../../../../locales/fr.json");

    fn named(title: &str) -> About {
        About {
            title: title.into(),
            poster_url: None,
            local_id: None,
        }
    }

    #[test]
    fn a_finished_download_names_its_title_once_and_what_it_is_about() {
        let row = download("d1", "completed", 0);

        let json = serde_json::to_value(completed(&row, &named("Dune"))).unwrap();

        assert_eq!(json["type"], COMPLETED);
        assert_eq!(json["params"]["title"]["value"], "Dune");
        assert_eq!(
            json["subject"],
            serde_json::json!({ "kind": SUBJECT, "id": "d1" })
        );
        assert_eq!(json["dedupeKey"], "tv.kroma.torrents/download.completed:d1");
        assert!(json.get("titleKey").is_none_or(|key| key == ""));
    }

    #[test]
    fn a_finished_download_opens_the_downloads_page() {
        let row = download("d1", "completed", 0);

        let json = serde_json::to_value(completed(&row, &named("Dune"))).unwrap();

        assert_eq!(json["link"], "/admin/downloads");
    }

    #[test]
    fn a_finished_download_shows_the_poster_of_its_request() {
        let row = download("d1", "completed", 0);
        let about = About {
            poster_url: Some("https://image.tmdb.org/t/p/w500/dune.jpg".into()),
            ..named("Dune")
        };

        let json = serde_json::to_value(completed(&row, &about)).unwrap();

        assert_eq!(json["imageUrl"], "https://image.tmdb.org/t/p/w500/dune.jpg");
    }

    #[test]
    fn a_title_already_in_the_library_offers_to_watch_it() {
        let row = download("d1", "completed", 0);
        let about = About {
            local_id: Some("m1".into()),
            ..named("Dune")
        };

        let spec = completed(&row, &about);

        assert_eq!(spec.actions.len(), 1);
        assert_eq!(spec.actions[0].verb, Some(ActionVerb::Watch));
        assert_eq!(spec.actions[0].href, "/movies/m1");
    }

    #[test]
    fn a_title_not_in_the_library_yet_offers_no_button() {
        let row = download("d1", "completed", 0);

        assert!(completed(&row, &named("Dune")).actions.is_empty());
    }

    #[test]
    fn the_type_it_sends_is_declared_with_wording_in_every_catalog() {
        let manifest: ModuleManifest = serde_json::from_str(MANIFEST).unwrap();
        let declared = manifest
            .notifications
            .iter()
            .find(|t| t.name == COMPLETED)
            .expect("module.json declares it");

        for catalog in [EN, FR] {
            let entries: serde_json::Value = serde_json::from_str(catalog).unwrap();
            for key in [&declared.title_key, &declared.body_key, declared.label()] {
                assert!(entries.get(key).is_some(), "{key} is missing");
            }
        }
        assert_eq!(manifest.notifications_problem(), None);
    }
}
