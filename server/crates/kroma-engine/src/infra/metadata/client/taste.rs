use crate::domain::metadata::{MovieCollection, TasteFacts};

use super::details_json::{collect_keywords, Details};

const MAX_ALSO_LIKED: usize = 20;

pub(super) const APPEND: &str = "keywords,recommendations";

pub(super) fn taste_of(d: &mut Details) -> TasteFacts {
    TasteFacts {
        keywords: d.keywords.take().map(collect_keywords).unwrap_or_default(),
        collection: d.belongs_to_collection.as_ref().map(|c| c.id),
        votes: Some(d.vote_count.unwrap_or(0)),
        also_liked: d
            .recommendations
            .take()
            .map(|page| page.results.into_iter().map(|r| r.id).take(MAX_ALSO_LIKED).collect())
            .unwrap_or_default(),
    }
}

pub(super) fn take_collection(d: &mut Details) -> Option<MovieCollection> {
    let entry = d.belongs_to_collection.take()?;
    let name = entry.name?;
    let name = name.trim();
    (entry.id > 0 && !name.is_empty()).then(|| MovieCollection {
        id: entry.id,
        name: name.to_owned(),
    })
}

#[cfg(test)]
mod tests;
