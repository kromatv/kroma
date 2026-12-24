pub(super) use crate::testing::keep_beside;
use crate::testing::TempPool;
use crate::translations::TransData;

use kroma_domain::{CastMember, Kind, MediaItem, Metadata, Show};

pub(super) fn pool() -> TempPool {
    crate::testing::temp_pool("loc")
}

pub(super) fn meta(title: &str) -> Metadata {
    Metadata {
        provider: "tmdb",
        tmdb_id: 1,
        title: Some(title.into()),
        tagline: Some("orig tagline".into()),
        overview: Some("orig overview".into()),
        genres: vec!["Original".into()],
        tmdb_genre_ids: vec![878],
        cast: vec![CastMember {
            name: "Actor".into(),
            tmdb_id: None,
            character: Some("Orig Char".into()),
            profile_url: None,
        }],
        tmdb_url: "x".into(),
        ..Metadata::blank()
    }
}

pub(super) fn item(id: &str, kind: Kind) -> MediaItem {
    MediaItem {
        id: id.into(),
        title: "T".into(),
        kind,
        container: "mkv".into(),
        library: "lib".into(),
        added_at: "t".into(),
        metadata: Some(meta("Original")),
        ..MediaItem::default()
    }
}

pub(super) fn show(id: &str) -> Show {
    Show {
        id: id.into(),
        title: "T".into(),
        library: "lib".into(),
        added_at: "t".into(),
        metadata: Some(meta("Show EN")),
        ..Show::default()
    }
}

pub(super) fn td(title: &str, characters: Vec<Option<String>>) -> TransData {
    TransData {
        title: Some(title.into()),
        characters,
        ..Default::default()
    }
}
