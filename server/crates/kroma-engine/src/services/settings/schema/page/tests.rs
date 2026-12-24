use serde_json::json;

use super::*;
use crate::db::testing::{TempPool, temp_pool};

fn stored() -> (TempPool, Settings) {
    let pool = temp_pool("settings-page");
    let settings = Settings::load(&pool);
    (pool, settings)
}

fn page<'a>(settings: &'a Settings, locale: &'a str) -> Page<'a> {
    Page { settings, locale }
}

#[test]
fn naming_one_option_leaves_the_others_as_they_are_stored() {
    let (_pool, settings) = stored();

    let row = page(&settings, "en").select("k", ["0", "15", "30"]);

    assert_eq!(
        row.naming("0", "Never".to_owned()).option_labels.unwrap(),
        ["Never", "15", "30"]
    );
}

#[test]
fn a_percentage_follows_the_typography_of_each_language() {
    let (_pool, settings) = stored();
    let labels = |locale| {
        let row = page(&settings, locale).percentage("resumeThreshold", &["5", "90"]);
        row.option_labels.unwrap()
    };

    assert_eq!(labels("en"), ["5%", "90%"]);
    assert_eq!(labels("fr"), ["5\u{a0}%", "90\u{a0}%"]);
}

#[test]
fn the_wire_names_the_labels_beside_the_options_and_only_when_there_are_some() {
    let (_pool, settings) = stored();
    let select = || page(&settings, "en").select("k", ["a"]);

    let plain = serde_json::to_value(select()).unwrap();
    let labelled = serde_json::to_value(select().naming("a", "A".to_owned())).unwrap();

    assert!(plain.get("optionLabels").is_none());
    assert_eq!(labelled["optionLabels"], json!(["A"]));
}
