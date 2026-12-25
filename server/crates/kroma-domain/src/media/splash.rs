use std::hash::{DefaultHasher, Hash, Hasher};

use serde::{Deserialize, Serialize};

/// One cover of the anonymous sign-in splash (`GET /api/splash`): enough to
/// paint a backdrop and caption it, and deliberately nothing more.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SplashEntry {
    pub kind: String,
    pub title: String,
    pub year: Option<u32>,
    #[serde(rename = "backdropUrl")]
    pub backdrop_url: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub rating: Option<f64>,
    #[serde(rename = "posterUrl", default, skip_serializing_if = "Option::is_none")]
    pub poster_url: Option<String>,
    /// A title the library does not hold: one the world watches this week.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub trending: bool,
}

/// Which titles one splash shows: at most `count`, the same ones in the same
/// order each time they are taken under the same `draw`.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct SplashSample {
    pub draw: u32,
    pub count: usize,
}

impl SplashSample {
    /// The sample of `titles`, each told apart by its `id`, whatever order they
    /// come in.
    pub fn of<T>(self, mut titles: Vec<T>, id: impl Fn(&T) -> &str) -> Vec<T> {
        titles.sort_by_cached_key(|title| self.place(id(title)));
        titles.truncate(self.count);
        titles
    }

    fn place(self, id: &str) -> u64 {
        let mut hasher = DefaultHasher::new();
        (self.draw, id).hash(&mut hasher);
        hasher.finish()
    }
}

#[cfg(test)]
mod tests {
    use std::collections::BTreeSet;

    use super::SplashSample;

    const TITLES: [&str; 5] = ["alien", "arrival", "dune", "heat", "ran"];

    fn drawn(draw: u32, titles: &[&'static str]) -> Vec<&'static str> {
        SplashSample { draw, count: 3 }.of(titles.to_vec(), |title| title)
    }

    #[test]
    fn one_draw_takes_the_same_titles_whatever_order_they_come_in() {
        let backwards: Vec<_> = TITLES.into_iter().rev().collect();

        assert_eq!(drawn(7, &TITLES), drawn(7, &backwards));
        assert_eq!(drawn(7, &TITLES).len(), 3);
    }

    #[test]
    fn every_title_comes_first_under_some_draw() {
        let firsts: BTreeSet<_> = (0..100).map(|draw| drawn(draw, &TITLES)[0]).collect();

        assert_eq!(firsts, BTreeSet::from(TITLES));
    }

    #[test]
    fn fewer_titles_than_asked_for_all_come() {
        assert_eq!(drawn(7, &["heat"]), ["heat"]);
        assert_eq!(drawn(7, &[]), [""; 0]);
    }
}
