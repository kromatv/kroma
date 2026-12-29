use std::io::Read;

use super::*;

fn body() -> Vec<u8> {
    let cards: Vec<String> = (0..200)
        .map(|n| format!(r#"{{"id":"m{n}","title":"Film {n}"}}"#))
        .collect();
    format!("[{}]", cards.join(",")).into_bytes()
}

fn gunzipped(bytes: &[u8]) -> Vec<u8> {
    let mut out = Vec::new();
    flate2::read::GzDecoder::new(bytes)
        .read_to_end(&mut out)
        .unwrap();
    out
}

fn unbrotlied(bytes: &[u8]) -> Vec<u8> {
    let mut out = Vec::new();
    brotli::Decompressor::new(bytes, 4096)
        .read_to_end(&mut out)
        .unwrap();
    out
}

#[test]
fn the_body_as_it_is_is_the_json_it_was_made_from() {
    let sent = SentJson::new(body());

    let json = sent.in_encoding(Encoding::Identity);

    assert_eq!(&json[..], &body()[..]);
}

#[test]
fn the_gzip_form_unpacks_to_the_same_json() {
    let sent = SentJson::new(body());

    let gzip = sent.in_encoding(Encoding::Gzip);

    assert!(gzip.len() < body().len());
    assert_eq!(gunzipped(&gzip), body());
}

#[test]
fn the_brotli_form_unpacks_to_the_same_json() {
    let sent = SentJson::new(body());

    let brotli = sent.in_encoding(Encoding::Brotli);

    assert!(brotli.len() < body().len());
    assert_eq!(unbrotlied(&brotli), body());
}

#[test]
fn a_compressed_form_is_made_only_once_asked_for() {
    let sent = SentJson::new(body());

    let before = (sent.holds(Encoding::Gzip), sent.holds(Encoding::Brotli));
    sent.in_encoding(Encoding::Brotli);

    assert_eq!(before, (false, false));
    assert!(sent.holds(Encoding::Brotli));
    assert!(!sent.holds(Encoding::Gzip));
    assert!(sent.holds(Encoding::Identity));
}

#[test]
fn a_body_made_in_every_encoding_holds_each_form() {
    let sent = SentJson::new(body()).in_every_encoding();

    assert!(sent.holds(Encoding::Gzip));
    assert!(sent.holds(Encoding::Brotli));
}

#[test]
fn each_form_is_named_as_content_encoding_names_it() {
    let named = [Encoding::Identity, Encoding::Gzip, Encoding::Brotli].map(Encoding::header);

    assert_eq!(named, [None, Some("gzip"), Some("br")]);
}

#[test]
fn a_body_sent_once_unpacks_to_the_same_json_in_every_form() {
    let sent = |encoding| compressed_once(Bytes::from(body()), encoding);

    assert_eq!(&sent(Encoding::Identity)[..], &body()[..]);
    assert_eq!(gunzipped(&sent(Encoding::Gzip)), body());
    assert_eq!(unbrotlied(&sent(Encoding::Brotli)), body());
}

#[test]
fn a_window_holds_the_whole_body_and_never_more_than_brotli_allows() {
    let windows = [0, 1_000, 1_009, 200_000, 50_000_000].map(window_over);

    assert_eq!(windows, [10, 10, 11, 18, 22]);
}

#[test]
fn a_value_is_held_as_its_json() {
    let sent = SentJson::of(&["Heat", "Alien"]).unwrap();

    assert_eq!(&sent.in_encoding(Encoding::Identity)[..], br#"["Heat","Alien"]"#);
}

#[test]
fn a_body_soon_made_again_is_compressed_as_one_sent_once() {
    let rows: Vec<String> = (0..2_000)
        .map(|n| format!("title {}", n * 7 % 613))
        .collect();

    let sent = SentJson::soon_made_again(&rows).unwrap();

    let json = sent.in_encoding(Encoding::Identity);
    for encoding in [Encoding::Gzip, Encoding::Brotli] {
        assert_eq!(
            sent.in_encoding(encoding),
            compressed_once(json.clone(), encoding)
        );
        assert!(sent.holds(encoding));
    }
}
