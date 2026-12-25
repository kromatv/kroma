//! The master playlist of one stream, for a player that has to be told more
//! than its media playlist says: the codecs in it, or the subtitle shown with
//! it.

use std::fmt::{self, Display, Formatter};

use axum::body::{to_bytes, Body};
use axum::http::{header, HeaderMap};
use axum::response::Response;
use kroma_media::hls::Variant;

pub struct Master {
    /// The address of the media playlist.
    pub media: String,
    pub variant: Option<Variant>,
    /// The address of the subtitle's own playlist.
    pub subtitles: Option<String>,
}

impl Master {
    /// `playlist` with this in place of what it lists, under its own headers,
    /// or as it is where this says nothing more.
    pub fn around(&self, mut playlist: Response) -> Response {
        if self.variant.is_none() && self.subtitles.is_none() {
            return playlist;
        }
        playlist.headers_mut().remove(header::CONTENT_LENGTH);
        playlist.map(|_| Body::from(self.to_string()))
    }
}

/// `playlist` with its text written again, under its own headers.
pub async fn in_place(playlist: Response, write: impl Fn(&str) -> String) -> Option<Response> {
    let (mut head, body) = playlist.into_parts();
    let text = to_bytes(body, usize::MAX).await.ok()?;
    let written = write(std::str::from_utf8(&text).ok()?);
    head.headers.remove(header::CONTENT_LENGTH);
    Some(Response::from_parts(head, Body::from(written)))
}

impl Display for Master {
    fn fmt(&self, f: &mut Formatter<'_>) -> fmt::Result {
        writeln!(f, "#EXTM3U\n#EXT-X-VERSION:7")?;
        if let Some(address) = &self.subtitles {
            writeln!(f, "#EXT-X-MEDIA:TYPE=SUBTITLES,GROUP-ID=\"subs\",NAME=\"Subtitles\",DEFAULT=YES,AUTOSELECT=YES,URI=\"{address}\"")?;
        }
        write!(f, "#EXT-X-STREAM-INF:BANDWIDTH=30000000")?;
        if let Some(variant) = &self.variant {
            write!(f, ",{variant}")?;
        }
        if self.subtitles.is_some() {
            write!(f, ",SUBTITLES=\"subs\"")?;
        }
        writeln!(f, "\n{}", self.media)
    }
}

/// How far into its title the film that a playlist's headers describe starts, in
/// seconds.
pub fn starts_at(headers: &HeaderMap) -> f64 {
    seconds(headers, "X-Hls-Start").unwrap_or(0.0)
}

/// How long the film that a playlist's headers describe goes on past its start,
/// in whole seconds. `None` where they name no end, or none past the start.
pub fn seconds_left(headers: &HeaderMap) -> Option<u64> {
    let start = starts_at(headers);
    let length = seconds(headers, "X-Media-Duration").filter(|length| length.is_finite())?;
    (length > start).then(|| (length - start).ceil() as u64)
}

fn seconds(headers: &HeaderMap, name: &str) -> Option<f64> {
    headers.get(name)?.to_str().ok()?.parse().ok()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn described(start: &str, length: &str) -> Response {
        Response::builder()
            .header("X-Hls-Start", start)
            .header("X-Media-Duration", length)
            .header(header::CONTENT_LENGTH, 15)
            .body(Body::from("the video alone"))
            .expect("a playlist")
    }

    fn master(subtitles: Option<&str>) -> Master {
        Master {
            media: "/media.m3u8?t=token".into(),
            variant: None,
            subtitles: subtitles.map(str::to_owned),
        }
    }

    async fn text(answer: Response) -> String {
        let bytes = to_bytes(answer.into_body(), 4096).await.expect("a body");
        String::from_utf8(bytes.to_vec()).expect("a playlist")
    }

    #[tokio::test]
    async fn a_subtitle_is_listed_beside_the_video_under_the_same_headers() {
        let answer = master(Some("/subtitles.m3u8?t=token")).around(described("30.5", "90"));

        assert_eq!(answer.headers()["X-Hls-Start"], "30.5");
        assert!(!answer.headers().contains_key(header::CONTENT_LENGTH));
        assert_eq!(
            text(answer).await,
            concat!(
                "#EXTM3U\n#EXT-X-VERSION:7\n",
                "#EXT-X-MEDIA:TYPE=SUBTITLES,GROUP-ID=\"subs\",NAME=\"Subtitles\",",
                "DEFAULT=YES,AUTOSELECT=YES,URI=\"/subtitles.m3u8?t=token\"\n",
                "#EXT-X-STREAM-INF:BANDWIDTH=30000000,SUBTITLES=\"subs\"\n",
                "/media.m3u8?t=token\n",
            )
        );
    }

    #[tokio::test]
    async fn a_player_that_needs_no_more_than_the_video_is_answered_the_video_alone() {
        let answer = master(None).around(described("0", "90"));

        assert_eq!(text(answer).await, "the video alone");
    }

    #[test]
    fn a_film_goes_on_from_its_start_to_its_end() {
        let left = |start, length| seconds_left(described(start, length).headers());

        assert_eq!(left("30.5", "90"), Some(60));
        assert_eq!(left("30", "30"), None);
        assert_eq!(left("30", "inf"), None);
        assert_eq!(seconds_left(&HeaderMap::new()), None);
    }
}
