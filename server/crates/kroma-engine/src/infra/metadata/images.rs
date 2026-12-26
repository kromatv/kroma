//! Every picture TMDB has for a title.

use anyhow::anyhow;
use serde::{Deserialize, Serialize};

use crate::db::Pool;

use super::answers::{kept, Kept};
use super::client::{api, tmdb_json};

const FRESH_FOR_MS: i64 = 12 * 60 * 60_000;
const NO_LANGUAGE: &str = "xx";

/// What TMDB is asked the pictures of, by its TMDB ids.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Pictured {
    Movie(u64),
    Show(u64),
    Season { show: u64, number: u32 },
    Episode { show: u64, season: u32, number: u32 },
}

impl Pictured {
    fn path(self) -> String {
        match self {
            Self::Movie(id) => format!("movie/{id}"),
            Self::Show(id) => format!("tv/{id}"),
            Self::Season { show, number } => format!("tv/{show}/season/{number}"),
            Self::Episode {
                show,
                season,
                number,
            } => format!("tv/{show}/season/{season}/episode/{number}"),
        }
    }
}

/// One picture TMDB has: its file name, the language of the words drawn on it
/// (`fr`), None when it has none, and its size.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(from = "RawImage")]
pub struct TmdbImage {
    pub file: String,
    pub language: Option<String>,
    pub width: u32,
    pub height: u32,
}

#[derive(Deserialize)]
struct RawImage {
    #[serde(alias = "file_path")]
    file: String,
    #[serde(alias = "iso_639_1")]
    language: Option<String>,
    #[serde(default)]
    width: u32,
    #[serde(default)]
    height: u32,
}

impl From<RawImage> for TmdbImage {
    fn from(raw: RawImage) -> Self {
        Self {
            file: drawn(raw.file.trim_start_matches('/')),
            language: raw
                .language
                .filter(|code| !code.is_empty() && code != NO_LANGUAGE),
            width: raw.width,
            height: raw.height,
        }
    }
}

/// `file`, or the PNG TMDB draws of it when it is an SVG, which KROMA cannot
/// read.
pub(super) fn drawn(file: &str) -> String {
    match file.strip_suffix(".svg") {
        Some(stem) => format!("{stem}.png"),
        None => file.to_string(),
    }
}

/// The pictures TMDB has for one title, each kind in TMDB's order.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default)]
pub struct TitleImages {
    pub posters: Vec<TmdbImage>,
    pub backdrops: Vec<TmdbImage>,
    pub logos: Vec<TmdbImage>,
    pub stills: Vec<TmdbImage>,
}

/// The pictures TMDB has for `of`, whatever their language, kept between asks:
/// fresh for half a day, past that answered as they are and read again behind.
/// An error when TMDB did not answer and nothing is kept.
pub fn kept_title_images(pool: &Pool, api_key: &str, of: Pictured) -> anyhow::Result<TitleImages> {
    let path = of.path();
    let key = format!("images:{path}");
    let kept_under = Kept {
        key: &key,
        fresh_ms: FRESH_FOR_MS,
    };
    let api_key = api_key.to_owned();
    kept(pool, &kept_under, move || {
        let url = format!("{}/{path}/images", api());
        tmdb_json(kroma_requests::tmdb::PURPOSE, &url, &api_key, &[])
            .map_err(|()| anyhow!("TMDB could not be asked for the pictures of {path}"))
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    use kroma_db::testing::temp_pool;
    use kroma_requests::testing::FakeTmdb;
    use serde_json::json;

    #[test]
    fn each_kind_of_title_is_asked_for_at_its_own_address() {
        let pool = temp_pool("title-images-1");
        let tmdb = FakeTmdb::start(|_| (200, json!({ "id": 1 })));
        let titles = [
            Pictured::Movie(9992),
            Pictured::Show(2316),
            Pictured::Season {
                show: 2316,
                number: 0,
            },
            Pictured::Episode {
                show: 2316,
                season: 1,
                number: 4,
            },
        ];

        for title in titles {
            kept_title_images(&pool, "key", title).unwrap();
        }

        let asked = tmdb.requests();
        let paths: Vec<&str> = asked
            .iter()
            .filter_map(|uri| uri.split('?').next())
            .collect();
        assert_eq!(
            paths,
            [
                "/movie/9992/images",
                "/tv/2316/images",
                "/tv/2316/season/0/images",
                "/tv/2316/season/1/episode/4/images",
            ]
        );
        assert!(
            asked.iter().all(|uri| !uri.contains("language")),
            "{asked:?}"
        );
    }

    #[test]
    fn a_picture_is_named_without_its_slash_and_an_svg_by_the_png_drawn_of_it() {
        let pool = temp_pool("title-images-2");
        let _tmdb = FakeTmdb::start(|_| {
            (
                200,
                json!({
                    "logos": [
                        { "file_path": "/a.svg", "iso_639_1": "fr", "width": 800, "height": 200 },
                        { "file_path": "/b.png", "iso_639_1": "xx", "width": 400, "height": 100 },
                        { "file_path": "/c.png", "iso_639_1": "" },
                    ],
                    "posters": [{ "file_path": "/p.jpg", "iso_639_1": null, "width": 2000, "height": 3000 }],
                }),
            )
        });

        let images = kept_title_images(&pool, "key", Pictured::Movie(1)).unwrap();

        let logos: Vec<(&str, Option<&str>)> = images
            .logos
            .iter()
            .map(|logo| (logo.file.as_str(), logo.language.as_deref()))
            .collect();
        assert_eq!(
            logos,
            [("a.png", Some("fr")), ("b.png", None), ("c.png", None)]
        );
        assert_eq!(
            images.posters,
            [TmdbImage {
                file: "p.jpg".into(),
                language: None,
                width: 2000,
                height: 3000,
            }]
        );
        assert!(images.backdrops.is_empty());
    }

    #[test]
    fn the_pictures_of_a_title_are_kept_and_a_failure_is_not() {
        let pool = temp_pool("title-images-3");
        let failing = FakeTmdb::start(|_| (500, json!({})));
        let failed = kept_title_images(&pool, "key", Pictured::Movie(1));
        drop(failing);
        let tmdb = FakeTmdb::start(|_| {
            (
                200,
                json!({ "backdrops": [{ "file_path": "/b.jpg", "iso_639_1": "en" }] }),
            )
        });

        let first = kept_title_images(&pool, "key", Pictured::Movie(1)).unwrap();
        let again = kept_title_images(&pool, "key", Pictured::Movie(1)).unwrap();

        assert!(failed.is_err());
        assert_eq!(first.backdrops[0].file, "b.jpg");
        assert_eq!(first, again);
        assert_eq!(tmdb.requests().len(), 1);
    }
}
