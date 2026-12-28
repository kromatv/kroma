use super::super::catalog::Traits;
use super::super::rank::Weights;
use super::Variant;

const ALONE: Weights = Weights {
    taste: 1.0,
    recent: 0.0,
    interests: 0.0,
    quality: 0.0,
    vector: 0.0,
    social: 0.0,
    fresh: 0.0,
    similar: 0.0,
    saved: 0.0,
    sway: 0.0,
    prior_votes: 0.0,
};

const KEYWORDS: f32 = 0.8;
const SAGA: f32 = 1.0;
const STUDIO: f32 = 0.3;
const SIMILAR: f32 = 0.15;
const PRIOR_VOTES: f32 = 300.0;
const RECENT: f32 = 0.25;
const INTERESTS: f32 = 0.25;

/// The home first, then the home without one signal at a time, then the home
/// with each trait and signal it does not count yet, then with the signals
/// that matter most counting twice.
pub const VARIANTS: [Variant; 19] = [
    variant("home", Weights::HOME, Traits::HOME),
    variant("without the rating", Weights { quality: 0.0, ..Weights::HOME }, Traits::HOME),
    variant("without freshness", Weights { fresh: 0.0, ..Weights::HOME }, Traits::HOME),
    variant("without the household", Weights { social: 0.0, ..Weights::HOME }, Traits::HOME),
    variant("without embeddings", Weights { vector: 0.0, ..Weights::HOME }, Traits::HOME),
    variant("without the daily sway", Weights { sway: 0.0, ..Weights::HOME }, Traits::HOME),
    variant("taste alone", ALONE, Traits::HOME),
    variant("with keywords", Weights::HOME, Traits { keywords: KEYWORDS, ..Traits::HOME }),
    variant("with sagas", Weights::HOME, Traits { collection: SAGA, ..Traits::HOME }),
    variant("with studios", Weights::HOME, Traits { studio: STUDIO, ..Traits::HOME }),
    variant(
        "with keywords, sagas and studios",
        Weights::HOME,
        Traits { keywords: KEYWORDS, collection: SAGA, studio: STUDIO, ..Traits::HOME },
    ),
    variant("with TMDB's similar titles", Weights { similar: SIMILAR, ..Weights::HOME }, Traits::HOME),
    variant("with ratings weighed by their votes", Weights { prior_votes: PRIOR_VOTES, ..Weights::HOME }, Traits::HOME),
    variant("with the last two weeks' taste", Weights { recent: RECENT, ..Weights::HOME }, Traits::HOME),
    variant(
        "with the last two weeks' taste counting as much as the rest",
        Weights { recent: Weights::HOME.taste, ..Weights::HOME },
        Traits::HOME,
    ),
    variant("with several tastes", Weights { interests: INTERESTS, ..Weights::HOME }, Traits::HOME),
    variant(
        "with several tastes in place of one",
        Weights { taste: 0.0, interests: Weights::HOME.taste, ..Weights::HOME },
        Traits::HOME,
    ),
    variant("with freshness counting twice", Weights { fresh: 2.0 * Weights::HOME.fresh, ..Weights::HOME }, Traits::HOME),
    variant("with the household counting twice", Weights { social: 2.0 * Weights::HOME.social, ..Weights::HOME }, Traits::HOME),
];

const fn variant(name: &'static str, weights: Weights, traits: Traits) -> Variant {
    Variant { name, weights, traits }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_first_one_is_the_home_as_everybody_sees_it() {
        let home = variant("home", Weights::HOME, Traits::HOME);

        assert_eq!(format!("{:?}", VARIANTS[0]), format!("{home:?}"));
    }
}
