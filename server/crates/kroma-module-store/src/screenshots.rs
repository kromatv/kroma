//! The pictures of its pages a module shows in the Store, served by this
//! server.
//!
//! A registry names each one by an address on a host of its author's choosing,
//! and a client that rendered it would tell that host who opened the page.
//! [`served`] turns the address into a path on this server, signed so only a
//! picture a registry named can be asked for, and [`picture`] fetches it.

use std::collections::BTreeMap;

use base64::prelude::{Engine, BASE64_URL_SAFE_NO_PAD};
use kroma_http::address::web_target;
use kroma_http::Fetch;
use ring::hmac;
use serde_json::Value;

use crate::catalog::is_language;

/// Where the paths [`served`] gives are answered.
pub const PREFIX: &str = "/api/images/module/";

const ENGLISH: &str = "en";
const MOST: usize = 8;
const LONGEST_ADDRESS: usize = 500;
const LARGEST_PICTURE: u64 = 4 * 1024 * 1024;
const MAX_TIME_SECS: u32 = 20;

/// The addresses of a module's pictures, by the language their pages are in.
pub type Screenshots = BTreeMap<String, Vec<String>>;

/// What a registry row shows of the module: its own pictures, which are in
/// English, and those of each language of its `translations`.
pub(crate) fn read(row: &Value) -> Screenshots {
    let translations = row.get("translations").and_then(Value::as_object);
    let spoken = translations.into_iter().flatten();
    std::iter::once((ENGLISH, row))
        .chain(spoken.map(|(tag, words)| (tag.as_str(), words)))
        .filter(|(tag, _)| is_language(tag))
        .map(|(tag, words)| (tag.to_string(), addresses(words)))
        .filter(|(_, pictures)| !pictures.is_empty())
        .collect()
}

fn addresses(words: &Value) -> Vec<String> {
    let listed = words.get("screenshots").and_then(Value::as_array);
    let named = listed.into_iter().flatten().filter_map(Value::as_str);
    named
        .filter(|address| is_picture_address(address))
        .take(MOST)
        .map(str::to_string)
        .collect()
}

fn is_picture_address(address: &str) -> bool {
    address.len() <= LONGEST_ADDRESS
        && address.starts_with("https://")
        && web_target(address).is_some()
}

/// `screenshots` with a path on this server in place of each address.
pub(crate) fn served(key: &str, screenshots: &Screenshots) -> Screenshots {
    screenshots
        .iter()
        .map(|(tag, pictures)| {
            let paths = pictures.iter().map(|address| path_of(key, address));
            (tag.clone(), paths.collect())
        })
        .collect()
}

fn path_of(key: &str, address: &str) -> String {
    let tag = hmac::sign(&signing_key(key), &claim(address));
    let signature = BASE64_URL_SAFE_NO_PAD.encode(tag);
    let address = BASE64_URL_SAFE_NO_PAD.encode(address);
    format!("{PREFIX}{signature}/{address}")
}

/// The address a path of this server stands for, or `None` for a path this
/// server did not sign with `key`.
pub fn named(key: &str, signature: &str, address: &str) -> Option<String> {
    let signature = BASE64_URL_SAFE_NO_PAD.decode(signature).ok()?;
    let address = String::from_utf8(BASE64_URL_SAFE_NO_PAD.decode(address).ok()?).ok()?;
    hmac::verify(&signing_key(key), &claim(&address), &signature).ok()?;
    Some(address)
}

fn signing_key(key: &str) -> hmac::Key {
    hmac::Key::new(hmac::HMAC_SHA256, key.as_bytes())
}

fn claim(address: &str) -> Vec<u8> {
    format!("module-screenshot:{address}").into_bytes()
}

/// A picture as its host sent it, under the media type its first bytes show.
#[derive(Debug, PartialEq, Eq)]
pub struct Picture {
    pub media_type: &'static str,
    pub bytes: Vec<u8>,
}

/// The picture at `address`, or `None` when its host is not on the public
/// internet, does not answer with it at once, or sends something else than a
/// PNG, a JPEG or a WebP. Blocking.
pub fn picture(address: &str) -> Option<Picture> {
    let answer = Fetch::new()
        .purpose("registry")
        .https_only()
        .public_only()
        .max_time(MAX_TIME_SECS)
        .max_bytes(LARGEST_PICTURE)
        .get(address)
        .and_then(kroma_http::Response::ensure_ok);
    let bytes = answer.ok()?.body;
    media_type(&bytes).map(|media_type| Picture { media_type, bytes })
}

fn media_type(bytes: &[u8]) -> Option<&'static str> {
    match bytes {
        [0x89, b'P', b'N', b'G', ..] => Some("image/png"),
        [0xFF, 0xD8, 0xFF, ..] => Some("image/jpeg"),
        [b'R', b'I', b'F', b'F', _, _, _, _, b'W', b'E', b'B', b'P', ..] => Some("image/webp"),
        _ => None,
    }
}

#[cfg(test)]
mod tests;
