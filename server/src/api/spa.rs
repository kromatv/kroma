use axum::extract::Request;
use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use kroma_config::Config;
use tower::ServiceExt;
use tower_http::services::ServeFile;

use crate::services::web_builds;

// Vite content-hashes every built asset, so hashed files are immutable (cache
// a year) while the shell and unhashed files revalidate. Without this the TV
// re-downloads the whole bundle on every app launch. `/api/*` is left untouched.
// A file that is not there is no answer to keep: the next build may have it.
pub(super) async fn spa_cache_headers(
    req: Request,
    next: axum::middleware::Next,
) -> Response {
    use axum::http::{HeaderValue, header};

    let path = req.uri().path().to_string();
    let mut res = next.run(req).await;
    if path.starts_with("/api/") || res.headers().contains_key(header::CACHE_CONTROL) {
        return res;
    }
    let is_there = !res.status().is_client_error() && !res.status().is_server_error();
    let policy = if is_there && is_hashed_asset(&path) {
        "public, max-age=31536000, immutable"
    } else {
        "no-cache"
    };
    res.headers_mut()
        .insert(header::CACHE_CONTROL, HeaderValue::from_static(policy));
    res
}

/// The part of the web client `req` asks for, from the earlier build that had it.
pub(super) async fn earlier_part(config: &Config, req: Request) -> Response {
    let Some(name) = req.uri().path().strip_prefix("/assets/").map(String::from) else {
        return StatusCode::NOT_FOUND.into_response();
    };
    let data = config.data_dir.clone();
    let found = tokio::task::spawn_blocking(move || web_builds::file(&data, &name)).await;
    match found.ok().flatten() {
        Some(file) => ServeFile::new(file).oneshot(req).await.into_response(),
        None => StatusCode::NOT_FOUND.into_response(),
    }
}

pub(super) fn accepts_html(headers: &axum::http::HeaderMap) -> bool {
    headers
        .get(axum::http::header::ACCEPT)
        .and_then(|v| v.to_str().ok())
        .is_some_and(|v| v.contains("text/html"))
}

const HASH_LEN: usize = 8;

// A Vite content-hashed asset (`Poster-BKMFTghM.js`, `assets/index-DXQwrN_7.css`,
// `cast-B6-ecRbX.js`): a `-<hash>` stem suffix and a non-HTML extension. The hash
// is base64url, so it may itself hold a `-`; a word of eight letters is no hash.
fn is_hashed_asset(path: &str) -> bool {
    let Some((stem, extension)) = path.rsplit_once('.') else {
        return false;
    };
    let hash = stem
        .len()
        .checked_sub(HASH_LEN + 1)
        .and_then(|before| stem.get(before..)?.strip_prefix('-'));
    extension != "html"
        && hash.is_some_and(|hash| {
            hash.bytes()
                .all(|b| b.is_ascii_alphanumeric() || b == b'_' || b == b'-')
                && hash
                    .bytes()
                    .any(|b| b.is_ascii_uppercase() || b.is_ascii_digit())
        })
}

#[cfg(test)]
mod tests {
    use axum::http::header::{
        ACCESS_CONTROL_ALLOW_ORIGIN, ACCESS_CONTROL_EXPOSE_HEADERS, CACHE_CONTROL, CONTENT_TYPE, VARY,
    };

    use super::*;
    use crate::api::test_support::{fetch, test_app_with_web};

    const NAVIGATION: &[(&str, &str)] = &[("accept", "text/html,application/xhtml+xml,*/*;q=0.8")];

    const HOUSE: (&str, &str) = ("origin", "http://192.168.1.20:5174");

    #[tokio::test]
    async fn a_client_side_route_falls_back_to_the_spa_shell_without_shadowing_the_api() {
        let t = test_app_with_web(&[
            ("_shell.html", "<!doctype html><title>KROMA</title>"),
            ("assets/index-DXQwrN_7.js", "console.log(1)"),
        ]);

        let (status, headers, _) = t
            .signed_out()
            .get_with("/assets/index-DXQwrN_7.js", &[])
            .await;
        assert_eq!(status, StatusCode::OK);
        assert_eq!(
            headers[CACHE_CONTROL],
            "public, max-age=31536000, immutable"
        );

        let (status, headers, _) = t.signed_out().get_with("/movies", NAVIGATION).await;
        assert_eq!(status, StatusCode::OK);
        assert_eq!(headers[CONTENT_TYPE], "text/html");
        assert_eq!(headers[CACHE_CONTROL], "no-cache");

        let (status, body) = t.signed_out().get("/api/auth/config").await;
        assert_eq!(status, StatusCode::OK);
        assert!(body.get("hasAccounts").is_some(), "{body}");
    }

    #[tokio::test]
    async fn a_missing_file_that_is_not_a_page_navigation_is_not_found() {
        let t = test_app_with_web(&[("_shell.html", "<!doctype html><title>KROMA</title>")]);

        for path in [
            "/robots.txt",
            "/llms.txt",
            "/.well-known/ard.json",
            "/assets/gone-DXQwrN_7.js",
        ] {
            let (status, headers, _) = t.signed_out().get_with(path, &[("accept", "*/*")]).await;

            assert_eq!(status, StatusCode::NOT_FOUND, "{path}");
            assert_eq!(headers[CACHE_CONTROL], "no-cache", "{path}");
        }
    }

    #[tokio::test]
    async fn a_tab_open_on_an_earlier_build_still_gets_the_parts_an_update_replaced() {
        let t = test_app_with_web(&[
            ("_shell.html", "<!doctype html><title>KROMA</title>"),
            ("assets/films-DXQwrN_7.js", "now"),
        ]);
        let before = t.state.config.data_dir.join("web-builds/1798000000-before");
        std::fs::create_dir_all(&before).unwrap();
        for file in ["films-DXQwrN_7.js", "films-BKMFTghM.js"] {
            std::fs::write(before.join(file), "before").unwrap();
        }

        for (file, build) in [("films-DXQwrN_7.js", "now"), ("films-BKMFTghM.js", "before")] {
            let path = format!("/assets/{file}");
            let (status, headers, body) = fetch(&t.app, &path, None, &[]).await;

            assert_eq!(status, StatusCode::OK, "{path}");
            assert_eq!(body, build.as_bytes(), "{path}");
            assert_eq!(headers[CONTENT_TYPE], "text/javascript", "{path}");
            assert_eq!(headers[CACHE_CONTROL], "public, max-age=31536000, immutable", "{path}");
        }
    }

    #[tokio::test]
    async fn a_file_of_the_web_client_is_answered_the_same_to_the_page_and_to_its_worker() {
        let t = test_app_with_web(&[
            ("_shell.html", "<!doctype html><title>KROMA</title>"),
            ("sw.js", "self.skipWaiting()"),
            ("assets/index-DXQwrN_7.js", "console.log(1)"),
        ]);
        let page = [NAVIGATION[0], HOUSE];

        for path in ["/", "/sw.js", "/assets/index-DXQwrN_7.js"] {
            let (_, from_the_page, _) = t.signed_out().get_with(path, &page).await;
            let (status, from_the_worker, _) = t.signed_out().get_with(path, NAVIGATION).await;

            assert_eq!(status, StatusCode::OK, "{path}");
            assert_eq!(from_the_page, from_the_worker, "{path}");
            assert_eq!(from_the_page[VARY], "accept-encoding", "{path}");
            assert!(from_the_page.get(ACCESS_CONTROL_EXPOSE_HEADERS).is_none(), "{path}");
        }
    }

    #[tokio::test]
    async fn a_client_from_another_origin_reads_that_a_route_does_not_exist() {
        let t = test_app_with_web(&[("_shell.html", "<!doctype html><title>KROMA</title>")]);

        for path in ["/api/not-in-this-version", "/modules/tv.example.gone/remoteEntry.js"] {
            let (status, headers, _) = t.signed_out().get_with(path, &[HOUSE]).await;

            assert_eq!(status, StatusCode::NOT_FOUND, "{path}");
            assert_eq!(headers[ACCESS_CONTROL_ALLOW_ORIGIN], HOUSE.1, "{path}");
        }
    }

    #[test]
    fn only_a_content_hashed_asset_may_be_cached_forever() {
        assert!(is_hashed_asset("/assets/index-DXQwrN_7.css"));
        assert!(is_hashed_asset("/assets/Poster-BKMFTghM.js"));
        assert!(!is_hashed_asset("/index.html"));
        assert!(!is_hashed_asset("/assets/entry-BKMFTghM.html"));
        assert!(!is_hashed_asset("/movies"));
        assert!(!is_hashed_asset("/favicon.ico"));
        assert!(!is_hashed_asset("/assets/logo-dark.svg"));
        assert!(!is_hashed_asset("/assets/logo-darkblue.svg"));
        assert!(!is_hashed_asset("/assets/-DXQw/N_7.svg"));
        assert!(is_hashed_asset("-DXQwrN_7.js"));
    }

    #[test]
    fn a_hash_holding_a_dash_is_still_a_content_hash() {
        assert!(is_hashed_asset("/assets/cast-B6-ecRbX.js"));
        assert!(is_hashed_asset("/assets/ui-L_FT-_o-.js"));
        assert!(is_hashed_asset("/assets/nav-UvXRyM2-.js"));
        assert!(is_hashed_asset("/assets/use-focus-ring-DTxN-gJP.js"));
        assert!(!is_hashed_asset("/assets/sun-and-moon.svg"));
        assert!(!is_hashed_asset("/assets/x-ab.js"));
    }
}
