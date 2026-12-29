use std::io::Read;

use axum::Router;
use axum::middleware::from_fn;
use axum::routing::get;
use tower::ServiceExt;

use super::*;

const JSON: &str = "application/json";

fn gunzipped(bytes: &[u8]) -> String {
    let mut out = String::new();
    let mut unpacked = flate2::read::GzDecoder::new(bytes);
    unpacked.read_to_string(&mut out).unwrap();
    out
}

async fn answered(length: usize, named: &[(header::HeaderName, &'static str)]) -> (HeaderMap, Bytes) {
    let named = named.to_vec();
    let body = move || async move {
        let mut res = "7".repeat(length).into_response();
        res.headers_mut().clear();
        for (header, value) in named {
            res.headers_mut().insert(header, HeaderValue::from_static(value));
        }
        res
    };
    let app = Router::new().route("/", get(body)).layer(from_fn(encode));
    let asked = Request::get("/").header(header::ACCEPT_ENCODING, "gzip");
    let res = app.oneshot(asked.body(Body::empty()).unwrap()).await.unwrap();
    let (parts, body) = res.into_parts();
    (parts.headers, whole(body).await.unwrap())
}

fn asking(value: &str) -> Encoding {
    let mut headers = HeaderMap::new();
    headers.insert(
        header::ACCEPT_ENCODING,
        HeaderValue::from_str(value).unwrap(),
    );
    accepted(&headers)
}

#[test]
fn a_browser_offering_brotli_beside_gzip_gets_brotli() {
    assert_eq!(asking("gzip, deflate, br"), Encoding::Brotli);
}

#[test]
fn a_client_offering_only_gzip_gets_gzip() {
    assert_eq!(asking("gzip"), Encoding::Gzip);
    assert_eq!(asking("GZIP"), Encoding::Gzip);
}

#[test]
fn the_form_weighed_highest_wins() {
    assert_eq!(asking("br;q=0.5, gzip"), Encoding::Gzip);
    assert_eq!(asking("br;q=0.9, gzip;q=0.4"), Encoding::Brotli);
}

#[test]
fn a_wildcard_stands_for_every_form_not_named() {
    assert_eq!(asking("*"), Encoding::Brotli);
    assert_eq!(asking("br;q=0, *"), Encoding::Gzip);
}

#[test]
fn a_caller_refusing_or_not_naming_compression_gets_the_json_as_it_is() {
    assert_eq!(asking("identity"), Encoding::Identity);
    assert_eq!(asking("gzip;q=0"), Encoding::Identity);
    assert_eq!(asking("br;q=high"), Encoding::Identity);
    assert_eq!(accepted(&HeaderMap::new()), Encoding::Identity);
}

#[tokio::test]
async fn a_json_answer_travels_in_the_form_the_caller_offers() {
    let small = 1_024;
    let large = 3 * LARGE;

    let (headers, packed) = answered(small, &[(header::CONTENT_TYPE, JSON)]).await;
    let (_, large_packed) = answered(large, &[(header::CONTENT_TYPE, JSON)]).await;

    assert_eq!(headers[header::CONTENT_ENCODING], "gzip");
    assert_eq!(headers[header::VARY], "accept-encoding");
    assert_eq!(gunzipped(&packed), "7".repeat(small));
    assert_eq!(gunzipped(&large_packed), "7".repeat(large));
}

#[tokio::test]
async fn a_small_answer_one_that_is_no_json_and_one_already_packed_travel_as_they_are() {
    let packed = [(header::CONTENT_TYPE, JSON), (header::CONTENT_ENCODING, "br")];

    let (small, _) = answered(1_023, &[(header::CONTENT_TYPE, JSON)]).await;
    let (words, body) = answered(2_000, &[(header::CONTENT_TYPE, "text/plain")]).await;
    let (already, kept) = answered(2_000, &packed).await;

    assert!(!small.contains_key(header::CONTENT_ENCODING));
    assert!(!words.contains_key(header::CONTENT_ENCODING));
    assert_eq!(already[header::CONTENT_ENCODING], "br");
    assert_eq!((body.len(), kept.len()), (2_000, 2_000));
}
