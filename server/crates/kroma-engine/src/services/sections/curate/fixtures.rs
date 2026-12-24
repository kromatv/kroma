use crate::model::{Kind, MediaItem};

use super::CatalogEntry;

pub(super) fn entry(id: &str, title: &str, rating: f32, director: &str) -> CatalogEntry {
    CatalogEntry {
        id: id.into(),
        title: title.into(),
        year: Some(2000),
        rating,
        genres: vec!["Drama".into()],
        directors: if director.is_empty() {
            vec![]
        } else {
            vec![director.into()]
        },
    }
}

fn director(name: &str) -> crate::model::CrewMember {
    crate::model::CrewMember {
        name: name.to_string(),
        tmdb_id: None,
        job: "Director".to_string(),
        profile_url: None,
    }
}

pub(super) fn meta(rating: f32, genres: &[&str], directors: &[&str]) -> crate::model::Metadata {
    crate::model::Metadata {
        provider: "tmdb",
        tmdb_id: 1,
        genres: genres.iter().map(ToString::to_string).collect(),
        rating: Some(rating),
        crew: directors.iter().copied().map(director).collect(),
        ..crate::model::Metadata::blank()
    }
}

pub(super) fn item(
    id: &str,
    title: &str,
    kind: Kind,
    m: Option<crate::model::Metadata>,
) -> MediaItem {
    MediaItem {
        id: id.into(),
        title: title.into(),
        kind,
        year: Some(2001),
        library: "lib".into(),
        added_at: "t".into(),
        metadata: m,
        ..MediaItem::default()
    }
}

// Extra helper: a catalog entry with an explicit year (the base `entry` fixes 2000).
pub(super) fn entry_year(id: &str, title: &str, rating: f32, year: u32) -> CatalogEntry {
    CatalogEntry {
        id: id.into(),
        title: title.into(),
        year: Some(year),
        rating,
        genres: vec!["Drama".into()],
        directors: vec![],
    }
}
