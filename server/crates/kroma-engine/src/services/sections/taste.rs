//! A viewer's watch history grouped in embedding space into a few "taste
//! groups", each told by its example titles, genres and themes, for the
//! `sections.personalize` job to name. The groups are found by arithmetic, so
//! the titles in them are always the library's own.

use std::collections::HashMap;

use crate::db::{self, Pool};
use crate::model::MediaItem;
use crate::services::sections::math::{dot, normalize};
use crate::services::sections::VectorCache;

/// Below this the home falls back to the static themed bank.
pub const MIN_WATCHED: usize = 5;

/// One taste group: `ids` and `titles` nearest to its centre first, `genres`
/// and `keywords` most common first.
#[derive(Debug, Clone)]
pub struct Cluster {
    pub ids: Vec<String>,
    pub titles: Vec<String>,
    pub genres: Vec<String>,
    pub keywords: Vec<String>,
}

/// Cluster `watched` into at most `k` taste groups, the biggest first. Empty
/// when the user has too little embeddable history. The same history gives the
/// same groups run to run.
pub fn cluster(pool: &Pool, vectors: &VectorCache, watched: &[String], k: usize) -> Vec<Cluster> {
    let mut vecs = vectors.vectors_for(watched);
    // A stale vector from a backend switch would poison the centroids.
    let dim = vecs.iter().map(|(_, v)| v.len()).max().unwrap_or(0);
    vecs.retain(|(_, v)| v.len() == dim);
    if vecs.len() < MIN_WATCHED {
        return Vec::new();
    }
    let ids: Vec<&str> = vecs.iter().map(|(id, _)| id.as_str()).collect();
    let items = db::items_by_ids(pool, &ids).unwrap_or_default();
    let known: HashMap<&str, &MediaItem> = items.iter().map(|it| (it.id.as_str(), it)).collect();
    let mut clusters: Vec<Cluster> = kmeans(&vecs, k.clamp(1, vecs.len()))
        .into_iter()
        .filter(|members| !members.is_empty())
        .map(|members| described(nearest_first(members), &known))
        .collect();
    clusters.sort_by_key(|group| std::cmp::Reverse(group.ids.len()));
    clusters
}

type Embedded = (String, Vec<f32>);

fn nearest_first(mut members: Vec<&Embedded>) -> Vec<String> {
    let centroid = centroid(&members);
    members.sort_by(|a, b| dot(&centroid, &b.1).total_cmp(&dot(&centroid, &a.1)));
    members.into_iter().map(|(id, _)| id.clone()).collect()
}

fn described(ids: Vec<String>, known: &HashMap<&str, &MediaItem>) -> Cluster {
    let items: Vec<&MediaItem> = ids
        .iter()
        .filter_map(|id| known.get(id.as_str()).copied())
        .collect();
    let facts = || items.iter().filter_map(|item| item.metadata.as_ref());
    Cluster {
        titles: items
            .iter()
            .map(|item| item.title.clone())
            .take(6)
            .collect(),
        genres: most_common(facts().flat_map(|meta| &meta.genres), 5),
        keywords: most_common(facts().flat_map(|meta| &meta.taste.keywords), 8),
        ids,
    }
}

fn most_common<'a>(words: impl Iterator<Item = &'a String>, n: usize) -> Vec<String> {
    let mut counts: HashMap<&String, usize> = HashMap::new();
    for word in words {
        *counts.entry(word).or_default() += 1;
    }
    let mut counts: Vec<(&String, usize)> = counts.into_iter().collect();
    counts.sort_by(|a, b| b.1.cmp(&a.1).then_with(|| a.0.cmp(b.0)));
    counts
        .into_iter()
        .take(n)
        .map(|(word, _)| word.clone())
        .collect()
}

const KMEANS_ITERS: usize = 12;

// Seeded from evenly spaced picks, so nothing here is drawn at random.
fn kmeans(vecs: &[Embedded], k: usize) -> Vec<Vec<&Embedded>> {
    let mut centroids: Vec<Vec<f32>> = (0..k).map(|c| vecs[c * vecs.len() / k].1.clone()).collect();
    for _ in 0..KMEANS_ITERS {
        let groups = nearest_to(&centroids, vecs);
        for (held, members) in centroids
            .iter_mut()
            .zip(groups)
            .filter(|(_, members)| !members.is_empty())
        {
            *held = centroid(&members);
        }
    }
    nearest_to(&centroids, vecs)
}

fn nearest_to<'v>(centroids: &[Vec<f32>], vecs: &'v [Embedded]) -> Vec<Vec<&'v Embedded>> {
    let mut groups = vec![Vec::new(); centroids.len()];
    for entry in vecs {
        let near = |c: &usize| dot(&centroids[*c], &entry.1);
        if let Some(best) = (0..centroids.len()).max_by(|a, b| near(a).total_cmp(&near(b))) {
            groups[best].push(entry);
        }
    }
    groups
}

fn centroid(members: &[&Embedded]) -> Vec<f32> {
    let mut sum = vec![0.0f32; members.first().map_or(0, |(_, v)| v.len())];
    for (_, vector) in members {
        for (total, x) in sum.iter_mut().zip(vector) {
            *total += x;
        }
    }
    normalize(&mut sum);
    sum
}

#[cfg(test)]
mod tests;
