use std::sync::{Arc, Mutex};

use serde_json::json;

use kroma::testing::{Fake, blocking};

use super::stage::{Stage, film, series};
use crate::points::torrents::grab::{Point, method};

const RELEASE: &str = "The.Matrix.1999.1080p.BluRay.x264-GRP";

#[derive(Default, Clone)]
struct Owed(Arc<Mutex<Vec<(String, bool)>>>);

impl Owed {
    fn asks(&self) -> Vec<(String, bool)> {
        self.0.lock().unwrap().clone()
    }

    fn listening(&self, stage: &Stage) -> Fake<Point> {
        let (asks, films) = (self.clone(), stage.path("films"));
        Fake::new().answers::<method::DropData>(move |ask| {
            asks.0.lock().unwrap().push((ask.id, films.exists()));
            Ok(true)
        })
    }
}

async fn deleting_after_import(tag: &str) -> (Stage, Owed) {
    let stage = Stage::new(tag).with_setting("acqDeleteAfterImport", json!(true));
    stage.holds(&format!("downloads/{RELEASE}/{RELEASE}.mkv"));
    let owed = Owed::default();
    let torrents = owed.listening(&stage);
    (stage.served_by(torrents).await, owed)
}

#[tokio::test]
async fn the_cleanup_of_a_download_is_asked_for_before_its_file_lands() {
    let (stage, owed) = deleting_after_import("cleanup-order").await;

    let stage = blocking(move || {
        stage.import(&film(&stage, RELEASE)).unwrap();
        stage
    })
    .await;

    assert_eq!(owed.asks(), [("d1".to_string(), false)]);
    assert_eq!(stage.files("films").len(), 1);
}

#[tokio::test]
async fn a_download_refused_before_its_library_is_known_owes_no_cleanup() {
    let (stage, owed) = deleting_after_import("cleanup-no-library").await;
    let stage = stage.with_libraries(Vec::new());

    let refused = blocking(move || stage.import(&film(&stage, RELEASE))).await;

    assert!(refused.is_err());
    assert!(owed.asks().is_empty());
}

#[tokio::test]
async fn a_download_refused_while_its_files_are_placed_already_owes_its_cleanup() {
    let (stage, owed) = deleting_after_import("cleanup-kind").await;

    let refused = blocking(move || stage.import(&series(&stage, "album", RELEASE))).await;

    assert!(refused.is_err());
    assert_eq!(owed.asks(), [("d1".to_string(), false)]);
}
