use std::path::Path;

use crate::origin::record_origin;
use crate::test_support::{install, ship_catalogs, supervisor};
use crate::{INSTALLED_DIR, MODULE_COMPONENT, NATIVE_BINARY, Source};

const ID: &str = "tv.example.listed";
const OLD: &str = r#""tagline": "Old""#;
const NEW: &str = r#""tagline": "New""#;

fn ships(dir: &Path, name: &str) {
    std::fs::write(dir.join(INSTALLED_DIR).join(ID).join(name), "bytes").unwrap();
}

#[test]
fn what_a_module_ships_is_read_once_until_its_folder_changes() {
    let dir = kroma_testing::temp_dir("shipped-once");
    install(dir.path(), ID, OLD);
    let sup = supervisor(dir.path());

    let library = sup.shipped(ID);
    ships(dir.path(), MODULE_COMPONENT);
    let kept = sup.shipped(ID);
    sup.listing_changed(ID);
    let read_again = sup.shipped(ID);

    assert_eq!(library.origin.kind, "unknown");
    assert!(!library.component && !library.native_build);
    assert!(!kept.component);
    assert!(read_again.component && !read_again.native_build);
}

#[test]
fn a_native_build_is_told_from_a_library() {
    let dir = kroma_testing::temp_dir("shipped-native");
    install(dir.path(), ID, OLD);
    ships(dir.path(), NATIVE_BINARY);

    let shipped = supervisor(dir.path()).shipped(ID);

    assert!(shipped.native_build && !shipped.component);
}

#[test]
fn a_start_reads_the_folder_again() {
    let dir = kroma_testing::temp_dir("shipped-start");
    install(dir.path(), ID, OLD);
    let sup = supervisor(dir.path());
    sup.shipped(ID);
    ships(dir.path(), NATIVE_BINARY);

    let refused = sup.spawn(ID).is_err();

    assert!(refused);
    assert!(sup.shipped(ID).native_build);
}

#[test]
fn a_listing_read_ahead_shows_what_was_there_then() {
    let dir = kroma_testing::temp_dir("shipped-ahead");
    install(dir.path(), ID, OLD);
    let sup = supervisor(dir.path());
    record_origin(&dir.path().join(INSTALLED_DIR).join(ID), Source::by_hand(None)).unwrap();

    sup.read_listings_ahead();
    std::fs::remove_dir_all(dir.path().join(INSTALLED_DIR)).unwrap();

    assert_eq!(sup.shipped(ID).origin.kind, "upload");
}

#[test]
fn only_the_module_that_changed_is_read_again() {
    const OTHER: &str = "tv.example.another";
    let dir = kroma_testing::temp_dir("shipped-one");
    install(dir.path(), ID, OLD);
    install(dir.path(), OTHER, OLD);
    let sup = supervisor(dir.path());
    let before = sup.installed_ids();
    install(dir.path(), ID, NEW);
    install(dir.path(), OTHER, NEW);

    sup.listing_changed(ID);
    let after = sup.installed_manifests();
    std::fs::remove_dir_all(dir.path().join(INSTALLED_DIR).join(ID)).unwrap();
    sup.listing_changed(ID);
    let left = sup.installed_ids();

    assert_eq!(before, [OTHER, ID]);
    let taglines: Vec<_> = after.iter().map(|m| m.tagline.as_deref()).collect();
    assert_eq!(taglines, [Some("Old"), Some("New")]);
    assert_eq!(left, [OTHER]);
}

#[test]
fn an_icon_is_read_once_until_its_module_changes() {
    let dir = kroma_testing::temp_dir("shipped-icon");
    install(dir.path(), ID, OLD);
    let sup = supervisor(dir.path());
    let drawn = |icon: &str| {
        std::fs::write(dir.path().join(INSTALLED_DIR).join(ID).join("icon.svg"), icon).unwrap();
    };
    let shown = || sup.icon(ID).map(|(_, bytes)| bytes);

    drawn("<svg/>");
    sup.read_listings_ahead();
    drawn("<svg id='new'/>");
    let kept = shown();
    sup.listing_changed(ID);
    let read_again = shown();

    assert_eq!(kept.as_deref(), Some(&b"<svg/>"[..]));
    assert_eq!(read_again.as_deref(), Some(&b"<svg id='new'/>"[..]));
}

#[test]
fn what_a_module_says_in_each_language_is_read_ahead_too() {
    const SAYS: &str = r#""notifications": [{ "type": "tv.example.listed/done", "category": "downloads",
        "titleKey": "done", "bodyKey": "done" }],
        "ui": { "title.actions": [{ "id": "find", "label": "find", "call": "/find" }] }"#;
    let dir = kroma_testing::temp_dir("shipped-catalogs");
    install(dir.path(), ID, SAYS);
    ship_catalogs(dir.path(), ID, &[("en", r#"{ "done": "Done", "find": "Find" }"#)]);
    let sup = supervisor(dir.path());

    sup.read_listings_ahead();
    std::fs::remove_dir_all(dir.path().join(INSTALLED_DIR)).unwrap();

    assert_eq!(sup.notification_types()[0].catalogs[0].0, "en");
    assert_eq!(sup.ui_actions()[0].catalogs[0].0, "en");
}
