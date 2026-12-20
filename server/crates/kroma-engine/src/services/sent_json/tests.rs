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
