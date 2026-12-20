use anyhow::anyhow;
use serde::{Deserialize, Serialize};

use kroma_domain::TmdbVideo;

use crate::db::Pool;

use super::answers::{kept, Kept};
use super::client::{api, tmdb_json, Target};

const FRESH_FOR_MS: i64 = 12 * 60 * 60_000;
const PURPOSE: &str = kroma_requests::tmdb::PURPOSE;

/// What TMDB lists for one title: its videos in the languages asked for, and
/// the language the title was made in.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct TitleVideos {
    pub original_language: Option<String>,
    pub videos: Vec<TmdbVideo>,
}

#[derive(Deserialize, Default)]
#[serde(default)]
struct Detail {
    original_language: Option<String>,
    videos: VideoList,
}

#[derive(Deserialize, Default)]
#[serde(default)]
struct VideoList {
    results: Vec<TmdbVideo>,
}

/// One title's videos for a viewer speaking `viewer`, read with the TMDB key
/// `api_key`.
#[derive(Debug, Clone)]
pub struct VideosAsk {
    pub api_key: String,
    pub target: Target,
    pub tmdb_id: u64,
    pub viewer: String,
}

/// [`title_videos`] for `ask`, kept between asks: fresh for half a day, past
/// that answered as it is and read again behind. `None` when TMDB did not
/// answer and nothing is kept.
pub fn kept_title_videos(pool: &Pool, ask: VideosAsk) -> Option<TitleVideos> {
    let path = ask.target.detail_path();
    let key = format!("videos:{path}:{}:{}", ask.tmdb_id, ask.viewer);
    let kept_under = Kept {
        key: &key,
        fresh_ms: FRESH_FOR_MS,
    };
    kept(pool, &kept_under, move || {
        title_videos(&ask.api_key, ask.target, ask.tmdb_id, &ask.viewer)
            .ok_or_else(|| anyhow!("TMDB listed no videos"))
    })
    .ok()
}

/// The videos TMDB lists for a title in `viewer`'s language, in English, and in
/// the language the title was made in, or `None` when TMDB did not answer.
pub fn title_videos(
    api_key: &str,
    target: Target,
    tmdb_id: u64,
    viewer: &str,
) -> Option<TitleVideos> {
    let path = target.detail_path();
    let base = api();
    let detail: Detail = tmdb_json(
        PURPOSE,
        &format!("{base}/{path}/{tmdb_id}"),
        api_key,
        &[
            ("append_to_response", "videos".to_string()),
            ("include_video_language", format!("{viewer},en")),
        ],
    )
    .ok()?;
    let original = detail.original_language.filter(|lang| !lang.is_empty());
    let mut videos = detail.videos.results;
    if let Some(lang) = original
        .as_deref()
        .filter(|lang| *lang != viewer && *lang != "en")
    {
        let more: VideoList = tmdb_json(
            PURPOSE,
            &format!("{base}/{path}/{tmdb_id}/videos"),
            api_key,
            &[("include_video_language", lang.to_string())],
        )
        .ok()?;
        videos.extend(more.results);
    }
    Some(TitleVideos {
        original_language: original,
        videos,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    use kroma_db::testing::temp_pool;
    use kroma_requests::testing::FakeTmdb;
    use serde_json::json;

    fn ask(tmdb_id: u64) -> VideosAsk {
        VideosAsk {
            api_key: "key".to_owned(),
            target: Target::Tv,
            tmdb_id,
            viewer: "fr".to_owned(),
        }
    }

    fn video(key: &str, lang: &str) -> serde_json::Value {
        json!({ "key": key, "site": "YouTube", "type": "Trailer", "iso_639_1": lang, "name": "Trailer", "official": true })
    }

    #[test]
    fn a_title_made_in_a_third_language_asks_for_its_trailers_too() {
        let tmdb = FakeTmdb::start(|path| match path {
            "/movie/496243" => (
                200,
                json!({ "original_language": "ko", "videos": { "results": [video("en", "en")] } }),
            ),
            "/movie/496243/videos" => (200, json!({ "results": [video("ko", "ko")] })),
            _ => (404, json!({})),
        });

        let found = title_videos("key", Target::Movie, 496243, "fr").unwrap();

        let keys: Vec<&str> = found.videos.iter().map(|v| v.key.as_str()).collect();
        assert_eq!(keys, vec!["en", "ko"]);
        assert_eq!(found.original_language.as_deref(), Some("ko"));
        assert!(tmdb
            .requests()
            .iter()
            .any(|r| r.contains("include_video_language=fr")));
    }

    #[test]
    fn a_title_made_in_english_asks_only_once() {
        let tmdb = FakeTmdb::start(|path| match path {
            "/movie/1061474" => (
                200,
                json!({ "original_language": "en", "videos": { "results": [video("vf", "fr")] } }),
            ),
            _ => (404, json!({})),
        });

        let found = title_videos("key", Target::Movie, 1061474, "fr").unwrap();

        assert_eq!(found.videos.len(), 1);
        assert_eq!(tmdb.requests().len(), 1);
    }

    #[test]
    fn a_failed_lookup_is_not_kept() {
        let _tmdb = FakeTmdb::start(|_| (500, json!({})));
        let pool = temp_pool("videos-failed");

        let failed = kept_title_videos(&pool, ask(1399));

        assert!(failed.is_none());
        assert!(kroma_db::tmdb_answers::tmdb_answer(&pool, "videos:tv:1399:fr")
            .unwrap()
            .is_none());
    }

    #[test]
    fn the_videos_read_once_answer_the_next_ask_without_tmdb() {
        let tmdb = FakeTmdb::start(|path| match path {
            "/tv/1396" => (
                200,
                json!({ "original_language": "en", "videos": { "results": [video("bb", "en")] } }),
            ),
            _ => (404, json!({})),
        });
        let pool = temp_pool("videos-kept");
        kept_title_videos(&pool, ask(1396)).unwrap();

        let again = kept_title_videos(&pool, ask(1396)).unwrap();

        assert_eq!(again.videos[0].key, "bb");
        assert_eq!(again.original_language.as_deref(), Some("en"));
        assert_eq!(tmdb.requests().len(), 1);
    }
}
