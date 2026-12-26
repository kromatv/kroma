//! Ordering titles for one viewer: how well each fits their taste, blended
//! with what the title has going for it on its own, then spread out so a row
//! is not ten of the same thing.

use std::collections::{HashMap, HashSet};

use super::catalog::Title;
use super::taste::Taste;

const DAY: f32 = 86_400.0;

const UNRATED: f32 = 0.55;
const AVERAGE_RATING: f32 = 0.65;
const FRESH_HALF_LIFE_DAYS: f32 = 30.0;

/// How much each signal counts in a ranking. The first eight are shares of a
/// weighted mean, `recent` being the taste of the last 14 days alone,
/// `interests` the fit to the closest of the viewer's few separate interests
/// and `similar` what TMDB recommends beside the titles the viewer liked; `saved` is added to a saved title's score, `sway` is the
/// width of the daily wobble, and `prior_votes` is how many votes at an
/// average rating each rating is blended with, so one few people gave counts
/// for less. 0 takes every rating as it stands.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Weights {
    pub taste: f32,
    pub recent: f32,
    pub interests: f32,
    pub quality: f32,
    pub vector: f32,
    pub social: f32,
    pub fresh: f32,
    pub similar: f32,
    pub saved: f32,
    pub sway: f32,
    pub prior_votes: f32,
}

impl Weights {
    /// What the home ranks with.
    pub const HOME: Self = Self {
        taste: 0.50,
        recent: 0.0,
        interests: 0.0,
        quality: 0.17,
        vector: 0.13,
        social: 0.10,
        fresh: 0.40,
        similar: 0.0,
        saved: 0.08,
        sway: 0.06,
        prior_votes: 0.0,
    };
}

/// Everything a ranking reads beyond the titles themselves.
pub struct Signals<'a> {
    pub taste: &'a Taste,
    /// Cosine of each title's embedding to what the viewer liked, when a
    /// module embeds titles. Absent entries carry no datum.
    pub vectors: &'a HashMap<String, f32>,
    /// What the household is watching, on 0..1.
    pub social: &'a HashMap<String, f32>,
    pub now: i64,
    /// Changes with the viewer and the day, so two people and two days do not
    /// get the same order out of the same scores.
    pub salt: u64,
    pub weights: Weights,
}

#[derive(Debug, Clone, Copy)]
pub struct Scored<'a> {
    pub title: &'a Title,
    pub score: f32,
}

struct Fit {
    taste: f32,
    recent: f32,
    interest: f32,
}

impl Fit {
    fn of(taste: &Taste, title: &Title) -> Self {
        Self {
            taste: taste.affinity(title),
            recent: taste.recent_affinity(title),
            interest: taste.interest_affinity(title),
        }
    }
}

struct Spans {
    taste: Option<(f32, f32)>,
    recent: Option<(f32, f32)>,
    interest: Option<(f32, f32)>,
    vector: Option<(f32, f32)>,
}

/// `pool` scored for the viewer, the best first.
pub fn rank<'a>(signals: &Signals, pool: impl IntoIterator<Item = &'a Title>) -> Vec<Scored<'a>> {
    let pool: Vec<&Title> = pool.into_iter().collect();
    let fits: Vec<Fit> = pool.iter().map(|t| Fit::of(signals.taste, t)).collect();
    let spans = Spans {
        taste: span(fits.iter().map(|f| f.taste)).filter(|_| !signals.taste.is_blank()),
        recent: span(fits.iter().map(|f| f.recent)),
        interest: span(fits.iter().map(|f| f.interest)),
        vector: span(pool.iter().filter_map(|t| signals.vectors.get(&t.facts.id).copied())),
    };
    best_first(pool.iter().zip(&fits).map(|(title, fit)| Scored {
        title,
        score: score(signals, &spans, (title, fit)),
    }))
}

/// `scored`, the best first, two of the same score by their ids.
pub fn best_first<'a>(scored: impl IntoIterator<Item = Scored<'a>>) -> Vec<Scored<'a>> {
    let mut scored: Vec<Scored> = scored.into_iter().collect();
    scored.sort_by(|a, b| {
        b.score
            .total_cmp(&a.score)
            .then_with(|| a.title.facts.id.cmp(&b.title.facts.id))
    });
    scored
}

fn score(signals: &Signals, spans: &Spans, (title, fit): (&Title, &Fit)) -> f32 {
    let w = &signals.weights;
    let id = &title.facts.id;
    let mut sum = w.quality * trusted(title, w.prior_votes)
        + w.fresh * freshness(title.facts.added_at, signals.now)
        + w.social * signals.social.get(id).copied().unwrap_or(0.0)
        + w.similar * signals.taste.similar.get(id).copied().unwrap_or(0.0);
    let mut weight = w.quality + w.fresh + w.social + w.similar;
    let spanned = [
        (w.taste, spans.taste, Some(fit.taste)),
        (w.recent, spans.recent, Some(fit.recent)),
        (w.interests, spans.interest, Some(fit.interest)),
        (w.vector, spans.vector, signals.vectors.get(id).copied()),
    ];
    for (share, span, value) in spanned {
        if let (Some((low, spread)), Some(value)) = (span, value) {
            sum += share * (value - low) / spread;
            weight += share;
        }
    }
    let mut score = sum / weight.max(f32::EPSILON);
    if signals.taste.saved.contains(id) {
        score += w.saved;
    }
    swayed(score, w.sway, (signals.salt, id))
}

/// `score` moved by the day's wobble of a title, at most half of `width` of it
/// either way.
pub fn swayed(score: f32, width: f32, (salt, id): (u64, &str)) -> f32 {
    score * (1.0 + width * (sway(salt, id) - 0.5))
}

/// The lowest of `values` and how far above it the highest is, `None` when
/// they do not differ.
pub fn span(values: impl Iterator<Item = f32>) -> Option<(f32, f32)> {
    let (low, high) = values.fold((f32::MAX, f32::MIN), |(l, h), v| (l.min(v), h.max(v)));
    (high - low > f32::EPSILON).then_some((low, high - low))
}

pub fn quality(title: &Title) -> f32 {
    title
        .facts
        .rating
        .map_or(UNRATED, |r| (r / 10.0).clamp(0.0, 1.0))
}

const ACCLAIMED: f32 = 0.78;

/// Whether people rate the title highly. One nobody rated is not.
pub fn is_acclaimed(title: &Title) -> bool {
    quality(title) >= ACCLAIMED
}

fn trusted(title: &Title, prior_votes: f32) -> f32 {
    let rated = quality(title);
    match title.facts.votes {
        Some(votes) if prior_votes > 0.0 && title.facts.rating.is_some() => {
            let votes = votes as f32;
            (votes * rated + prior_votes * AVERAGE_RATING) / (votes + prior_votes)
        }
        _ => rated,
    }
}

/// Halved every 30 days since the title arrived. One that arrived on no known
/// day, `0`, is as old as can be.
pub fn freshness(added_at: i64, now: i64) -> f32 {
    freshness_over(FRESH_HALF_LIFE_DAYS, added_at, now)
}

/// [`freshness`] halved every `half_life_days` instead.
pub fn freshness_over(half_life_days: f32, added_at: i64, now: i64) -> f32 {
    let age_days = (now - added_at).max(0) as f32 / DAY;
    0.5f32.powf(age_days / half_life_days)
}

/// FNV-1a of `text`, another for each `salt`.
pub fn hash(salt: u64, text: &str) -> u64 {
    text.bytes().fold(0xcbf2_9ce4_8422_2325 ^ salt, |hash, byte| {
        (hash ^ u64::from(byte)).wrapping_mul(0x0000_0100_0000_01b3)
    })
}

fn sway(salt: u64, id: &str) -> f32 {
    (hash(salt, id) >> 40) as f32 / (1u64 << 24) as f32
}

/// The salt of one viewer on one day.
pub fn salt(user_id: &str, day: i64) -> u64 {
    hash(0, user_id) ^ (day as u64).wrapping_mul(0x9e37_79b9_7f4a_7c15)
}

const SAMENESS_COST: f32 = 0.12;
const LOOK_BACK: usize = 3;
const WINDOW_FACTOR: usize = 3;

/// The best `n` of `ranked`, reordered so neighbours differ: each pick pays for
/// the genres it shares with the few picked just before it. The first pick is
/// always the best one.
pub fn spread<'a>(ranked: &[Scored<'a>], n: usize) -> Vec<&'a Title> {
    let mut window: Vec<Scored> = ranked.iter().take(n * WINDOW_FACTOR).copied().collect();
    let mut picked: Vec<&Title> = Vec::with_capacity(n);
    while picked.len() < n && !window.is_empty() {
        let recent = &picked[picked.len().saturating_sub(LOOK_BACK)..];
        let (best, _) = window
            .iter()
            .enumerate()
            .map(|(index, candidate)| {
                let sameness = recent
                    .iter()
                    .map(|earlier| shared_genres(earlier, candidate.title))
                    .fold(0.0, f32::max);
                (index, candidate.score - SAMENESS_COST * sameness)
            })
            .max_by(|a, b| a.1.total_cmp(&b.1).then_with(|| b.0.cmp(&a.0)))
            .expect("the window is not empty");
        picked.push(window.remove(best).title);
    }
    picked
}

pub(super) fn shared_genres(a: &Title, b: &Title) -> f32 {
    let mine: HashSet<u32> = a.genres.iter().copied().collect();
    let theirs: HashSet<u32> = b.genres.iter().copied().collect();
    let union = mine.union(&theirs).count();
    if union == 0 {
        return 0.0;
    }
    mine.intersection(&theirs).count() as f32 / union as f32
}

/// What the rest of a household that watches what `user_id` watches also
/// watched, on 0..1. Empty for a household of one.
pub fn cowatched(plays: &[(String, String)], user_id: &str) -> HashMap<String, f32> {
    let mut by_user: HashMap<&str, HashSet<&str>> = HashMap::new();
    for (user, title) in plays {
        by_user.entry(user).or_default().insert(title);
    }
    let Some(mine) = by_user.get(user_id) else {
        return HashMap::new();
    };
    let mut scores: HashMap<String, f32> = HashMap::new();
    for (user, theirs) in &by_user {
        if *user == user_id {
            continue;
        }
        let common = mine.intersection(theirs).count() as f32;
        if common == 0.0 {
            continue;
        }
        let kinship = common / ((mine.len() * theirs.len()) as f32).sqrt();
        for title in theirs.difference(mine) {
            *scores.entry((*title).to_string()).or_default() += kinship;
        }
    }
    to_top(scores)
}

/// Each of `ranked` with how high it stands, from 1.0 for the first down to
/// one share of the list for the last.
pub fn by_place(ranked: Vec<String>) -> impl Iterator<Item = (String, f32)> {
    let len = ranked.len() as f32;
    ranked.into_iter().enumerate().map(move |(place, id)| (id, (len - place as f32) / len))
}

pub(super) fn to_top(mut scores: HashMap<String, f32>) -> HashMap<String, f32> {
    let top = scores.values().copied().fold(f32::MIN_POSITIVE, f32::max);
    for score in scores.values_mut() {
        *score /= top;
    }
    scores
}

#[cfg(test)]
mod tests;
