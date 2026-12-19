use super::*;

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
