use axum::http::request::Parts;

use crate::api::media_ticket::PARAM;

const BYTE_ROUTES: &[&str] = &[
    "stream",
    "hls",
    "subtitles",
    "storyboard",
    "storyboard.img",
    "preview",
];

/// Whether `parts` asks for a title's bytes with its media ticket in the URL.
pub(super) fn ticketed_bytes(parts: &Parts) -> bool {
    on_a_byte_route(parts.uri.path()) && carries_ticket(parts.uri.query())
}

fn on_a_byte_route(path: &str) -> bool {
    let mut segments = path.split('/').skip(1);
    let head = (
        segments.next(),
        segments.next(),
        segments.next(),
        segments.next(),
    );
    matches!(
        head,
        (Some("api"), Some("items"), Some(id), Some(route))
            if !id.is_empty() && BYTE_ROUTES.contains(&route)
    ) || matches!(
        head,
        (Some("api"), Some("shows"), Some(id), Some("preview")) if !id.is_empty()
    )
}

fn carries_ticket(query: Option<&str>) -> bool {
    query.is_some_and(|query| {
        query
            .split('&')
            .filter_map(|pair| pair.split_once('='))
            .any(|(key, value)| key == PARAM && !value.is_empty())
    })
}

#[cfg(test)]
mod tests {
    use axum::http::Request;

    use super::*;

    fn asks(uri: &str) -> bool {
        let (parts, ()) = Request::get(uri).body(()).unwrap().into_parts();
        ticketed_bytes(&parts)
    }

    #[test]
    fn every_byte_route_with_a_ticket_may_be_read_from_anywhere() {
        for uri in [
            "/api/items/itm_1/stream?t=abc",
            "/api/items/itm_1/hls/copy/0/0/index.m3u8?video=h264&t=abc",
            "/api/items/itm_1/hls/copy/0/0/seg_3.m4s?t=abc",
            "/api/items/itm_1/subtitles/2?t=abc",
            "/api/items/itm_1/subtitles/dl/sub.vtt?t=abc",
            "/api/items/itm_1/storyboard?t=abc",
            "/api/items/itm_1/storyboard.img?t=abc",
            "/api/items/itm_1/preview?av1=true&t=abc",
            "/api/shows/shw_1/preview?t=abc",
        ] {
            assert!(asks(uri), "{uri} stayed closed");
        }
    }

    #[test]
    fn a_byte_route_without_a_ticket_stays_closed() {
        assert!(!asks("/api/items/itm_1/stream"));
        assert!(!asks("/api/items/itm_1/stream?t="));
        assert!(!asks("/api/items/itm_1/stream?ticket=abc"));
    }

    #[test]
    fn a_ticket_opens_nothing_but_the_byte_routes() {
        for uri in [
            "/api/items/itm_1?t=abc",
            "/api/items/itm_1/next?t=abc",
            "/api/items/itm_1/download?t=abc",
            "/api/items//stream?t=abc",
            "/api/shows//preview?t=abc",
            "/api/shows/shw_1/stream?t=abc",
            "/api/media/home?t=abc",
            "/api/health?t=abc",
            "/items/itm_1/stream?t=abc",
        ] {
            assert!(!asks(uri), "{uri} opened");
        }
    }
}
