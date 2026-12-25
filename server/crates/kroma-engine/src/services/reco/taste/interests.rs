//! A taste split into the few separate things a viewer likes, so one who
//! watches horror and animated films is matched on each, not on their blur.

use super::super::catalog::{Catalog, Title};
use super::leaning::Leaning;

const MOST: usize = 4;
const TITLES_PER_INTEREST: usize = 3;
const ROUNDS: usize = 6;

pub fn split(catalog: &Catalog, liked: &[(String, f32)]) -> Vec<Leaning> {
    let titles: Vec<(&Title, f32)> = liked
        .iter()
        .filter_map(|(id, weight)| catalog.get(id).map(|title| (title, *weight)))
        .collect();
    if titles.is_empty() {
        return Vec::new();
    }
    let count = (titles.len() / TITLES_PER_INTEREST).min(MOST);
    let mut interests = seeds(&titles, count);
    for _ in 0..ROUNDS {
        interests = regroup(&titles, &interests);
    }
    interests
}

fn seeds(titles: &[(&Title, f32)], count: usize) -> Vec<Leaning> {
    let mut picked = vec![Leaning::of([titles[0]])];
    while picked.len() < count {
        let farthest = titles
            .iter()
            .min_by(|a, b| nearest(&picked, a.0).1.total_cmp(&nearest(&picked, b.0).1))
            .expect("there is a title");
        picked.push(Leaning::of([*farthest]));
    }
    picked
}

fn regroup(titles: &[(&Title, f32)], interests: &[Leaning]) -> Vec<Leaning> {
    let mut groups: Vec<Vec<(&Title, f32)>> = interests.iter().map(|_| Vec::new()).collect();
    for &(title, weight) in titles {
        groups[nearest(interests, title).0].push((title, weight));
    }
    groups.into_iter().filter(|group| !group.is_empty()).map(Leaning::of).collect()
}

fn nearest(interests: &[Leaning], title: &Title) -> (usize, f32) {
    interests
        .iter()
        .map(|interest| interest.fit(title))
        .enumerate()
        .fold((0, f32::MIN), |best, (index, fit)| if fit > best.1 { (index, fit) } else { best })
}

#[cfg(test)]
mod tests;
