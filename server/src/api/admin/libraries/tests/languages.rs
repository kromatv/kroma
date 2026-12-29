use axum::http::StatusCode;
use kroma_engine::infra::events::Envelope;
use serde_json::{json, Value};
use tokio::sync::broadcast::Receiver;

use crate::api::test_support::{demo_item_id, demo_library_ids, demo_show_id, test_app, TestApp};
use crate::db::translations::{self, TransData};
use crate::services::settings::{set_library_defs, LibraryDef};

struct Catalogue {
    app: TestApp,
    films: String,
    film: String,
    show: String,
}

fn catalogue_named_in(languages: &[&str]) -> Catalogue {
    let app = test_app();
    let film = demo_item_id("Blade Runner 2049");
    let show = demo_show_id("Planet Earth II");
    for language in languages {
        let named = TransData {
            title: Some(language.to_uppercase()),
            ..TransData::default()
        };
        for (kind, id) in [("item", &film), ("show", &show)] {
            let source = translations::TMDB;
            translations::put(&app.state.db, kind, id, language, source, &named).unwrap();
        }
    }
    let films = demo_library_ids().0;
    let library = LibraryDef {
        id: films.clone(),
        name: "Films".into(),
        kind: "mixed".into(),
        folders: Vec::new(),
        auto_scan: true,
        languages: Default::default(),
    };
    set_library_defs(&app.state.settings, &app.state.db, &[library]);
    Catalogue {
        app,
        films,
        film,
        show,
    }
}

impl Catalogue {
    async fn edit(&self, patch: Value) -> (StatusCode, Value) {
        let uri = format!("/api/admin/libraries/{}", self.films);
        self.app.owner().patch(&uri, patch).await
    }

    async fn library(&self) -> Value {
        let (_, body) = self.app.owner().get("/api/admin/libraries").await;
        let mut held = body["libraries"].as_array().unwrap().iter();
        held.find(|library| library["id"] == json!(self.films))
            .unwrap()
            .clone()
    }

    async fn read(&self, uri: &str, reader: &str) -> Value {
        let headers = [("accept-language", reader)];
        self.app.owner().get_with(uri, &headers).await.2
    }

    async fn film_read_by(&self, reader: &str) -> Value {
        self.read(&format!("/api/items/{}", self.film), reader)
            .await["title"]
            .clone()
    }

    async fn listed(&self, list: &str, reader: &str) -> Value {
        let id = if list == "movies" {
            &self.film
        } else {
            &self.show
        };
        let body = self.read(&format!("/api/{list}"), reader).await;
        let mut titles = body.as_array().unwrap().iter();
        titles.find(|title| title["id"] == json!(id)).unwrap()["title"].clone()
    }
}

fn scan_started(events: &mut Receiver<Envelope>) -> bool {
    std::iter::from_fn(|| events.try_recv().ok())
        .map(|sent| serde_json::from_str::<Value>(sent.payload_unrouted()).unwrap())
        .any(|event| event["type"] == "job.started" && event["key"] == "library.scan")
}

#[tokio::test]
async fn a_library_given_a_language_shows_its_titles_in_it_to_everyone_at_once() {
    let c = catalogue_named_in(&["ja", "fr", "de"]);
    assert_eq!(c.listed("movies", "fr").await, "FR");
    assert_eq!(c.listed("shows", "fr").await, "FR");

    let (status, _) = c.edit(json!({ "language": "ja" })).await;

    assert_eq!(status, StatusCode::NO_CONTENT);
    for reader in ["fr", "de"] {
        assert_eq!(c.listed("movies", reader).await, "JA");
        assert_eq!(c.film_read_by(reader).await, "JA");
    }
    assert_eq!(c.listed("shows", "fr").await, "FR");
}

#[tokio::test]
async fn a_title_its_library_language_lacks_is_shown_in_the_second() {
    let c = catalogue_named_in(&["fr", "de", "en"]);

    c.edit(json!({ "language": "ja", "secondLanguage": "fr" }))
        .await;

    assert_eq!(c.film_read_by("de").await, "FR");
}

#[tokio::test]
async fn a_library_given_back_to_its_readers_is_read_in_each_ones_language() {
    let c = catalogue_named_in(&["ja", "fr", "de"]);
    c.edit(json!({ "language": "ja", "secondLanguage": "fr" }))
        .await;

    c.edit(json!({ "language": null })).await;

    let library = c.library().await;
    assert!(library.get("language").is_none());
    assert!(library.get("secondLanguage").is_none());
    assert_eq!(c.listed("movies", "de").await, "DE");
}

#[tokio::test]
async fn a_library_says_its_languages_and_an_edit_that_names_none_keeps_them() {
    let c = catalogue_named_in(&[]);
    c.edit(json!({ "language": "ja", "secondLanguage": "fr" }))
        .await;
    let mut events = c.app.state.events.subscribe();

    c.edit(json!({ "name": "Anime" })).await;

    assert!(!scan_started(&mut events));
    let library = c.library().await;
    assert_eq!(library["name"], "Anime");
    assert_eq!(library["language"], "ja");
    assert_eq!(library["secondLanguage"], "fr");
}

#[tokio::test]
async fn a_language_titles_are_not_kept_in_is_refused() {
    let c = catalogue_named_in(&[]);
    for unknown in [
        json!({ "language": "tlh" }),
        json!({ "language": "ja", "secondLanguage": "tlh" }),
    ] {
        let (status, body) = c.edit(unknown).await;

        assert_eq!(status, StatusCode::BAD_REQUEST);
        assert_eq!(body["code"], "error.libraryLanguageUnknown");
    }
    assert!(c.library().await.get("language").is_none());
}

#[tokio::test]
async fn the_languages_offered_are_the_ones_titles_are_kept_in() {
    let c = catalogue_named_in(&[]);

    let (_, body) = c.app.owner().get("/api/admin/libraries").await;

    assert_eq!(body["languages"], json!(crate::i18n::content_locales()));
}

#[tokio::test]
async fn saving_the_whole_library_with_other_languages_reads_no_folder_again() {
    let c = catalogue_named_in(&[]);
    let library = c.library().await;
    let form = json!({
        "name": library["name"],
        "kind": library["kind"],
        "folders": library["folders"],
        "autoScan": library["autoScan"],
        "language": "ja",
    });

    let mut events = c.app.state.events.subscribe();

    c.edit(form.clone()).await;
    assert_eq!(c.library().await["language"], "ja");
    assert!(!scan_started(&mut events));

    c.edit(form).await;
    assert!(scan_started(&mut events));
}
