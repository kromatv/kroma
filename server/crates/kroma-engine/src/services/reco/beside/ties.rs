use super::super::catalog::{Kind, Likeness, Title};
use super::super::genre::ANIMATION;
use super::super::rank::quality;
use super::super::scale::{fame, stretched};
use super::Seed;

const YEARS_APART: f32 = 10.0;

/// One thing that can bring two titles together, each its place in [`Ties`].
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Tie {
    Traits,
    Genres,
    Cast,
    Directors,
    Themes,
    Studios,
    Years,
    Drawn,
    SameFame,
    Fame,
    Rating,
    Embeddings,
}

/// Every tie with the name a job gives it.
pub const TIES: [(Tie, &str); 12] = [
    (Tie::Traits, "everything they are made of"),
    (Tie::Genres, "genres"),
    (Tie::Cast, "actors"),
    (Tie::Directors, "directors"),
    (Tie::Themes, "themes"),
    (Tie::Studios, "studios"),
    (Tie::Years, "years"),
    (Tie::Drawn, "both animated or neither"),
    (Tie::SameFame, "as well known"),
    (Tie::Fame, "how many rated it"),
    (Tie::Rating, "rating"),
    (Tie::Embeddings, "embeddings"),
];

const KINDS: [(Tie, Kind); 5] = [
    (Tie::Genres, Kind::Genre),
    (Tie::Cast, Kind::Cast),
    (Tie::Directors, Kind::Director),
    (Tie::Themes, Kind::Theme),
    (Tie::Studios, Kind::Studio),
];

/// What each tie says of one title beside another, on 0..1.
pub type Ties = [f32; TIES.len()];

impl Seed<'_> {
    /// What ties each title of `pool` to the seed, in its order. Resemblance
    /// and embeddings run from the farthest of `pool` to the nearest.
    pub fn ties(&self, pool: &[&Title]) -> Vec<Ties> {
        let alike: Vec<Likeness> = pool.iter().map(|title| self.title.likeness(title)).collect();
        let near = pool
            .iter()
            .map(|title| self.vectors.get(&title.facts.id).copied());
        let traits = stretched(alike.iter().map(|alike| Some(alike.whole)));
        let near = stretched(near);
        let spans = traits.into_iter().zip(near);
        pool.iter()
            .zip(alike)
            .zip(spans)
            .map(|((title, alike), (traits, near))| {
                let mut ties = between(self.title, title, &alike);
                ties[Tie::Traits as usize] = traits;
                ties[Tie::Embeddings as usize] = near;
                ties
            })
            .collect()
    }
}

fn between(seed: &Title, title: &Title, alike: &Likeness) -> Ties {
    let mut ties = Ties::default();
    for (tie, kind) in KINDS {
        ties[tie as usize] = alike.by_kind[kind as usize];
    }
    let drawn = seed.has_genre(ANIMATION) == title.has_genre(ANIMATION);
    ties[Tie::Years as usize] = years(seed, title);
    ties[Tie::Drawn as usize] = f32::from(drawn);
    ties[Tie::SameFame as usize] = 1.0 - (fame(seed) - fame(title)).abs();
    ties[Tie::Fame as usize] = fame(title);
    ties[Tie::Rating as usize] = quality(title);
    ties
}

fn years(seed: &Title, title: &Title) -> f32 {
    seed.facts.year.zip(title.facts.year).map_or(0.0, |(a, b)| {
        0.5f32.powf(a.abs_diff(b) as f32 / YEARS_APART)
    })
}

#[cfg(test)]
mod tests;
