use super::super::rank::Weights;

/// One thing the ranking weighs, each its place in a [`Reading`].
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Signal {
    Genres,
    Cast,
    Directors,
    Decade,
    Form,
    Themes,
    Studios,
    Recent,
    Interests,
    ThisHour,
    Refused,
    Embeddings,
    Rating,
    Votes,
    Household,
    Trending,
    Fresh,
    JustIn,
    Lately,
    Released,
    Similar,
    Saved,
    AskedFor,
    AskedByAnother,
    Saga,
    Season,
    Shown,
}

const HOME: Weights = Weights::HOME;

/// Every signal with the name a job gives it and what it counts for in the
/// home's own weights, `0.0` for one the home does not read.
pub const SIGNALS: [(Signal, &str, f32); 27] = [
    (Signal::Genres, "genres", HOME.taste),
    (Signal::Cast, "actors", HOME.taste),
    (Signal::Directors, "directors", HOME.taste),
    (Signal::Decade, "decade", HOME.taste),
    (Signal::Form, "film or show", HOME.taste),
    (Signal::Themes, "themes", HOME.taste),
    (Signal::Studios, "studios", HOME.taste),
    (Signal::Recent, "the last two weeks' taste", HOME.recent),
    (Signal::Interests, "several tastes", HOME.interests),
    (Signal::ThisHour, "what is watched at this hour", 0.0),
    (Signal::Refused, "like what was turned down", 0.0),
    (Signal::Embeddings, "embeddings", HOME.vector),
    (Signal::Rating, "rating", HOME.quality),
    (Signal::Votes, "how many rated it", 0.0),
    (Signal::Household, "household", HOME.social),
    (Signal::Trending, "trending", HOME.social),
    (Signal::Fresh, "added this month", HOME.fresh),
    (Signal::JustIn, "added these days", 0.0),
    (Signal::Lately, "added this half-year", 0.0),
    (Signal::Released, "released lately", 0.0),
    (Signal::Similar, "TMDB's similar titles", HOME.similar),
    (Signal::Saved, "saved", HOME.saved),
    (Signal::AskedFor, "asked for by the viewer", 0.0),
    (Signal::AskedByAnother, "asked for by another", 0.0),
    (Signal::Saga, "carries on a saga", 0.0),
    (Signal::Season, "season", 0.0),
    (Signal::Shown, "shown for days and left", 0.0),
];

/// What each signal says of one title for one viewer, most of it on 0..1.
pub type Reading = [f32; SIGNALS.len()];
