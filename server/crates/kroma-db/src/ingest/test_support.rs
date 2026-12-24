use crate::testing::TempPool;
use kroma_domain::{
    CastMember, Kind, Library, LibraryKind, MediaFile, MediaItem, Metadata, Show, VideoStream,
};
use std::collections::HashMap;

pub(super) fn pool() -> TempPool {
    crate::testing::temp_pool("ingest")
}

pub(super) fn video() -> VideoStream {
    VideoStream {
        codec: "hevc".into(),
        width: Some(3840),
        height: Some(2160),
        hdr: false,
        bit_depth: Some(10),
        hdr_format: None,
        dolby_vision_profile: None,
        color: None,
    }
}

pub(super) fn lib(id: &str) -> Library {
    Library {
        id: id.into(),
        name: "L".into(),
        kind: LibraryKind::Movies,
        path: "/x".into(),
        item_count: 0,
    }
}

pub(super) fn file(id: &str, abs: &str, probed: bool) -> MediaFile {
    MediaFile {
        id: id.into(),
        rel_path: Some(format!("{id}.mkv")),
        container: "mkv".into(),
        duration_ms: if probed { Some(7_200_000) } else { None },
        video: if probed { Some(video()) } else { None },
        size: Some(1000),
        probed,
        abs_path: Some(abs.into()),
        ..MediaFile::default()
    }
}

pub(super) fn movie(id: &str, title: &str, library: &str, files: Vec<MediaFile>) -> MediaItem {
    MediaItem {
        id: id.into(),
        title: title.into(),
        kind: Kind::Movie,
        year: Some(2021),
        library: library.into(),
        added_at: "t".into(),
        files,
        ..MediaItem::default()
    }
}

pub(super) fn mtimes_of(items: &[MediaItem], mtime: i64) -> HashMap<String, Option<i64>> {
    items
        .iter()
        .flat_map(|i| i.files.iter())
        .map(|f| (f.id.clone(), Some(mtime)))
        .collect()
}

pub(super) fn meta(tmdb: u64, title: &str) -> Metadata {
    Metadata {
        provider: "tmdb",
        tmdb_id: tmdb,
        imdb_id: Some("tt1".into()),
        title: Some(title.into()),
        overview: Some("an overview".into()),
        release_date: Some("2021-01-01".into()),
        genres: vec!["Science Fiction".into()],
        tmdb_genre_ids: vec![878],
        rating: Some(8.0),
        certification: Some("PG-13".into()),
        poster_url: Some("/api/images/p.webp".into()),
        cast: vec![CastMember {
            name: "Timothee".into(),
            tmdb_id: None,
            character: Some("Paul".into()),
            profile_url: None,
        }],
        tmdb_url: "https://tmdb/1".into(),
        ..Metadata::blank()
    }
}

pub(super) fn show(id: &str, library: &str) -> Show {
    Show {
        id: id.into(),
        title: "Severance".into(),
        library: library.into(),
        added_at: "t".into(),
        ..Show::default()
    }
}

pub(super) fn episode(id: &str, show: &str, number: u32) -> MediaItem {
    MediaItem {
        kind: Kind::Episode,
        show_id: Some(show.into()),
        show_title: Some("Severance".into()),
        season: Some(1),
        episode: Some(number),
        ..movie(
            id,
            "Episode",
            "lib",
            vec![file(&format!("{id}-f"), &format!("/media/{id}.mkv"), false)],
        )
    }
}
