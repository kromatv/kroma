use kroma_http::fake;
use kroma_http::Response;
use serde_json::json;

use super::*;

const KEY: &str = "0123456789abcdef0123456789abcdef";
const LIGHTS: &str = "https://pictures.example/lights.webp";
const WEBP: &[u8] = b"RIFF\x04\0\0\0WEBPVP8 ";

fn parts(path: &str) -> (&str, &str) {
    path.strip_prefix(PREFIX).unwrap().split_once('/').unwrap()
}

fn answered(host: &str, status: u16, body: &'static [u8]) -> Option<Picture> {
    let origin = format!("https://{host}");
    fake::serve(
        &origin,
        std::sync::Arc::new(move |_| Response::new(status, body)),
    );
    let picture = picture(&format!("{origin}/one"));
    fake::stop(&origin);
    picture
}

#[test]
fn a_row_shows_its_pictures_in_english_and_in_each_language_it_translates_them_to() {
    let row = json!({
        "screenshots": [LIGHTS],
        "translations": {
            "fr": { "screenshots": ["https://pictures.example/lumieres.webp"] },
            "de": { "name": "Licht" },
            "Not a language": { "screenshots": [LIGHTS] }
        }
    });

    let shown = read(&row);

    assert_eq!(shown.keys().collect::<Vec<_>>(), ["en", "fr"]);
    assert_eq!(shown["en"], [LIGHTS]);
    assert_eq!(shown["fr"], ["https://pictures.example/lumieres.webp"]);
}

#[test]
fn an_address_that_is_not_https_is_too_long_or_is_no_text_is_not_shown() {
    let longest = format!("{LIGHTS:x<LONGEST_ADDRESS$}");
    let long = format!("{longest}x");
    let row = json!({ "screenshots": ["http://pictures.example/a.png", "data:image/png;base64,AA", long, 7, "https://", longest] });

    assert_eq!(read(&row)["en"], [longest]);
}

#[test]
fn a_module_shows_eight_pictures_at_most() {
    let many: Vec<String> = (0..12).map(|n| format!("{LIGHTS}?{n}")).collect();

    assert_eq!(read(&json!({ "screenshots": many }))["en"], many[..8]);
}

#[test]
fn a_path_stands_for_the_address_it_was_given_for_and_hides_it_from_the_client() {
    let shown = read(&json!({ "screenshots": [LIGHTS] }));

    let paths = served(KEY, &shown);
    let (signature, address) = parts(&paths["en"][0]);

    assert!(!paths["en"][0].contains("pictures.example"));
    assert_eq!(named(KEY, signature, address).as_deref(), Some(LIGHTS));
}

#[test]
fn a_path_this_server_did_not_sign_stands_for_nothing() {
    let path = path_of(KEY, LIGHTS);
    let (signature, address) = parts(&path);
    let elsewhere = BASE64_URL_SAFE_NO_PAD.encode("https://10.0.0.1/admin");

    assert_eq!(named(KEY, signature, &elsewhere), None);
    assert_eq!(named("another key", signature, address), None);
    assert_eq!(named(KEY, "", address), None);
    assert_eq!(named(KEY, "not base64!", address), None);
    assert_eq!(named(KEY, signature, "not base64!"), None);
}

#[test]
fn a_picture_comes_with_the_type_its_bytes_show() {
    let png = answered("png.example", 200, b"\x89PNG\r\n").unwrap();
    let jpeg = answered("jpeg.example", 200, b"\xFF\xD8\xFF\xE0").unwrap();
    let webp = answered("webp.example", 200, WEBP).unwrap();

    assert_eq!(png.media_type, "image/png");
    assert_eq!(jpeg.media_type, "image/jpeg");
    assert_eq!((webp.media_type, webp.bytes), ("image/webp", WEBP.to_vec()));
}

#[test]
fn an_answer_that_is_no_picture_or_no_success_is_not_passed_on() {
    assert_eq!(answered("page.example", 200, b"<html></html>"), None);
    assert_eq!(answered("drawing.example", 200, b"<svg></svg>"), None);
    assert_eq!(answered("gone.example", 404, WEBP), None);
}

#[test]
fn a_picture_on_the_servers_own_network_is_not_fetched() {
    assert_eq!(answered("192.168.1.20", 200, WEBP), None);
}
