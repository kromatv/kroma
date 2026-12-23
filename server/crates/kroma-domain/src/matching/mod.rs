//! Pure TMDB candidate matching: normalize titles, score search hits against the
//! `(title, year)` a filename parsed to, and pick the best one or reject them all.
//! Zero I/O: the HTTP half lives in the engine's `infra::metadata::search`.

mod normalize;

use normalize::{dice, normalize_core, normalize_every_letter, strip_article};

pub use normalize::{beyond_latin, normalize, normalize_all_scripts, strip_combining};

/// One TMDB search hit, reduced to what scoring needs.
#[derive(Debug, Clone, Default, PartialEq)]
pub struct Candidate {
    pub tmdb_id: u64,
    // Localized title (`title` for movies, `name` for shows).
    pub title: String,
    pub original_title: String,
    pub year: Option<u32>,
    pub votes: u32,
}

#[derive(Debug, Clone, Copy)]
pub struct Query<'a> {
    pub title: &'a str,
    pub year: Option<u32>,
}

// Below this we record a miss rather than store a wrong poster: nothing
// downstream re-questions a bad match.
pub const MIN_SCORE: f32 = 0.35;

const SIM_WEIGHT: f32 = 0.75;
// Same year rescues a partial title match, e.g. a foreign filename resolving to
// an English `title`/`original_title` pair.
const YEAR_EXACT: f32 = 0.25;
// Off by one: release year vs. festival/production year, extremely common.
const YEAR_NEAR: f32 = 0.10;
// Years that genuinely disagree: almost always a different title entirely.
const YEAR_FAR: f32 = -0.35;
// Tiny nudge so a well-known title outranks an obscure namesake; capped low
// enough that it can never overturn a title or year signal.
const VOTES_WEIGHT: f32 = 0.03;
const VOTES_CAP: u32 = 2000;
// An article-dropped match ("Matrix" vs "The Matrix") must never tie a literal
// title, or "A Scary Movie" outranks the real "Scary Movie" on TMDB's ordering
// alone. Cap it just below a perfect score.
const ARTICLE_MATCH_CEIL: f32 = 0.97;

/// Score one candidate in `0.0..=1.0`. See [`MIN_SCORE`] for the accept cutoff.
pub fn score(query: &Query, candidate: &Candidate) -> f32 {
    score_of(query, candidate, title_match(query.title, candidate))
}

fn score_of(query: &Query, candidate: &Candidate, similarity: f32) -> f32 {
    let years_apart = query
        .year
        .zip(candidate.year)
        .map(|(asked, found)| asked.abs_diff(found));
    let year = match years_apart {
        Some(0) => YEAR_EXACT,
        Some(1) => YEAR_NEAR,
        Some(_) => YEAR_FAR,
        // One side has no year: no evidence either way.
        None => 0.0,
    };
    let votes = VOTES_WEIGHT * (candidate.votes.min(VOTES_CAP) as f32 / VOTES_CAP as f32);
    (SIM_WEIGHT * similarity + year + votes).clamp(0.0, 1.0)
}

// Best title similarity across the candidate's localized and original titles,
// 1.0 only when one of them is the query letter for letter.
fn title_match(query: &str, candidate: &Candidate) -> f32 {
    title_similarity(query, &candidate.title)
        .max(title_similarity(query, &candidate.original_title))
}

// Over the letters of every script, and over the Latin ones alone for a name
// written twice ("千と千尋の神隠し Spirited Away").
fn title_similarity(query: &str, title: &str) -> f32 {
    let whole = likeness(
        &normalize_every_letter(query),
        &normalize_every_letter(title),
    );
    let (query, title) = (normalize_core(query), normalize_core(title));
    if has_letters(&query) && has_letters(&title) {
        return whole.max(likeness(&query, &title));
    }
    whole
}

fn has_letters(folded: &str) -> bool {
    folded.contains(|c: char| c.is_ascii_alphabetic())
}

// An article-dropped match rescues an article difference ("Matrix" vs "The
// Matrix") without ever tying the literal title.
fn likeness(query: &str, title: &str) -> f32 {
    let loose = dice(&strip_article(query), &strip_article(title));
    dice(query, title).max(ARTICLE_MATCH_CEIL * loose)
}

/// The best candidate and its score, or `None` when nothing clears [`MIN_SCORE`].
pub fn pick_best<'a>(query: &Query, candidates: &'a [Candidate]) -> Option<(&'a Candidate, f32)> {
    candidates
        .iter()
        .map(|candidate| {
            let similarity = title_match(query.title, candidate);
            (
                candidate,
                score_of(query, candidate, similarity),
                similarity,
            )
        })
        .filter(|&(_, score, _)| score >= MIN_SCORE)
        // Rank by score, then break ties deterministically so the pick never rides
        // on TMDB's result ordering: a literal title over an article-variant, then
        // the better-known film (votes), then the lower id.
        .max_by(|a, b| {
            a.1.total_cmp(&b.1)
                .then(a.2.total_cmp(&b.2))
                .then(a.0.votes.cmp(&b.0.votes))
                .then(b.0.tmdb_id.cmp(&a.0.tmdb_id))
        })
        .map(|(candidate, score, _)| (candidate, score))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn cand(id: u64, title: &str, year: Option<u32>) -> Candidate {
        Candidate {
            tmdb_id: id,
            title: title.to_string(),
            original_title: title.to_string(),
            year,
            votes: 0,
        }
    }

    #[test]
    fn exact_title_and_year_scores_near_one() {
        let q = Query {
            title: "The Matrix",
            year: Some(1999),
        };
        assert!(score(&q, &cand(603, "The Matrix", Some(1999))) > 0.99);
    }

    #[test]
    fn a_matching_year_lifts_a_partial_title_over_the_bar() {
        // Filenames drop or mangle subtitles constantly; the year is what makes
        // the remainder trustworthy enough to accept.
        let q = Query {
            title: "Blade Runner",
            year: Some(2017),
        };
        let s = score(&q, &cand(335984, "Blade Runner 2049", Some(2017)));
        assert!(s > 0.8, "expected a confident match, got {s}");
    }

    #[test]
    fn an_unrecognizable_title_is_rejected_even_on_an_exact_year() {
        // TMDB sometimes answers through an alternative title we never see, so
        // neither `title` nor `original_title` resembles the query. We choose to
        // record a miss: a wrong poster is invisible and nothing downstream
        // re-questions it, whereas a miss is visible and manually fixable.
        let q = Query {
            title: "Les Evades",
            year: Some(1994),
        };
        assert!(score(&q, &cand(278, "The Shawshank Redemption", Some(1994))) < MIN_SCORE);
    }

    #[test]
    fn a_wrong_year_sinks_an_otherwise_plausible_title() {
        let q = Query {
            title: "It",
            year: Some(2017),
        };
        assert!(score(&q, &cand(1, "It Follows", Some(2014))) < MIN_SCORE);
    }

    #[test]
    fn pick_best_prefers_the_right_year_over_tmdb_ordering() {
        // What TMDB returns first for "It" is not what the file is.
        let q = Query {
            title: "It",
            year: Some(1990),
        };
        let candidates = vec![cand(474350, "It", Some(2017)), cand(437, "It", Some(1990))];
        let (best, _) = pick_best(&q, &candidates).expect("a match");
        assert_eq!(best.tmdb_id, 437);
    }

    #[test]
    fn pick_best_rejects_everything_when_nothing_is_close() {
        let q = Query {
            title: "Some Obscure Documentary",
            year: None,
        };
        assert!(pick_best(&q, &[cand(1, "Frozen", Some(2013))]).is_none());
    }

    #[test]
    fn pick_best_matches_on_the_original_title() {
        let q = Query {
            title: "La Haine",
            year: None,
        };
        let c = Candidate {
            tmdb_id: 406,
            title: "Hate".to_string(),
            original_title: "La Haine".to_string(),
            year: Some(1995),
            votes: 0,
        };
        assert!(pick_best(&q, &[c]).is_some());
    }

    #[test]
    fn a_title_in_any_script_is_matched_on_its_own_letters() {
        for title in [
            "Сталкер",
            "七人の侍",
            "기생충",
            "Ζορμπάς",
            "عمر المختار",
            "ואלס עם באשיר",
        ] {
            let q = Query { title, year: None };
            let there = Candidate {
                original_title: title.to_string(),
                ..cand(1, "Something Else", None)
            };
            let found = [cand(2, "Другое кино", None), there];

            let (best, score) = pick_best(&q, &found).expect(title);

            assert_eq!((best.tmdb_id, score), (1, 0.75), "{title}");
        }
    }

    #[test]
    fn a_name_written_in_two_scripts_is_matched_by_either_of_them() {
        let q = Query {
            title: "千と千尋の神隠し Spirited Away",
            year: Some(2001),
        };

        assert_eq!(score(&q, &cand(129, "Spirited Away", Some(2001))), 1.0);
    }

    #[test]
    fn a_number_alone_does_not_match_two_titles_of_another_script() {
        let q = Query {
            title: "Брат 2",
            year: None,
        };

        assert!(score(&q, &cand(1, "Ёлки 2", None)) < MIN_SCORE);
        assert!(score(&q, &cand(2, "2", None)) < MIN_SCORE);
    }

    #[test]
    fn a_latin_title_does_not_match_another_script_on_a_number_they_share() {
        let (latin, cyrillic) = ("It 2017", "Остров сокровищ 2017");

        for (title, found) in [(latin, cyrillic), (cyrillic, latin)] {
            let q = Query { title, year: None };

            assert!(score(&q, &cand(1, found, None)) < MIN_SCORE, "{title}");
        }
    }

    #[test]
    fn a_score_that_just_reaches_the_bar_is_a_match() {
        let q = Query {
            title: "abcdefgh12345678",
            year: None,
        };
        let candidates = [cand(1, "abcdefghijklmnop", None)];

        let (_, score) = pick_best(&q, &candidates).expect("a match");

        assert_eq!(score, MIN_SCORE);
    }

    #[test]
    fn an_article_variant_scores_below_a_literal_title() {
        let q = Query {
            title: "Scary Movie",
            year: Some(2026),
        };
        let exact = score(&q, &cand(1, "Scary Movie", Some(2026)));
        let variant = score(&q, &cand(2, "A Scary Movie", Some(2026)));
        assert_eq!(exact, 1.0);
        assert!(
            variant < exact,
            "variant {variant} should sit below exact {exact}"
        );
        assert!(
            variant > 0.9,
            "variant {variant} should stay a strong match"
        );
    }

    #[test]
    fn pick_best_prefers_an_exact_title_over_an_article_variant() {
        let q = Query {
            title: "Scary Movie",
            year: Some(2026),
        };
        let exact = Candidate {
            tmdb_id: 1273221,
            title: "Scary Movie".to_string(),
            original_title: "Scary Movie".to_string(),
            year: Some(2026),
            votes: 40,
        };
        let variant = Candidate {
            tmdb_id: 1513026,
            title: "A Scary Movie".to_string(),
            original_title: "Una película de miedo".to_string(),
            year: Some(2026),
            votes: 3,
        };
        let exact_first = [exact.clone(), variant.clone()];
        assert_eq!(
            pick_best(&q, &exact_first).expect("a match").0.tmdb_id,
            1273221
        );
        let variant_first = [variant, exact];
        assert_eq!(
            pick_best(&q, &variant_first).expect("a match").0.tmdb_id,
            1273221
        );
    }

    #[test]
    fn votes_break_a_tie_between_identical_titles() {
        let q = Query {
            title: "Titan",
            year: None,
        };
        let obscure = Candidate {
            votes: 3,
            ..cand(1, "Titan", None)
        };
        let famous = Candidate {
            votes: 5000,
            ..cand(2, "Titan", None)
        };
        let candidates = [obscure, famous];
        let (best, _) = pick_best(&q, &candidates).expect("a match");
        assert_eq!(best.tmdb_id, 2);
    }

    #[test]
    fn a_year_counts_when_it_agrees_or_almost_and_against_a_title_when_it_does_not() {
        let q = Query {
            title: "Titan",
            year: Some(2000),
        };

        let scores = [2000, 1999, 2001, 1998, 2002]
            .map(|year| score(&q, &cand(1, "Titan", Some(year))))
            .map(|score| (score * 100.0).round() as u32);

        assert_eq!(scores, [100, 85, 85, 40, 40]);
    }

    #[test]
    fn votes_add_up_to_a_cap() {
        let q = Query {
            title: "Titan",
            year: None,
        };

        let scores = [0, 1000, 2000, 5000]
            .map(|votes| Candidate {
                votes,
                ..cand(1, "Titan", None)
            })
            .map(|found| (score(&q, &found) * 1000.0).round() as u32);

        assert_eq!(scores, [750, 765, 780, 780]);
    }

    #[test]
    fn a_literal_title_nobody_voted_for_beats_a_famous_article_variant() {
        let q = Query {
            title: "Scary Movie",
            year: Some(2026),
        };
        let famous = Candidate {
            votes: 5000,
            ..cand(1, "A Scary Movie", Some(2026))
        };
        let by_its_title = Candidate {
            original_title: "Una película de miedo".to_string(),
            ..cand(2, "Scary Movie", Some(2026))
        };
        let by_its_original_title = Candidate {
            title: "Una película de miedo".to_string(),
            ..cand(3, "Scary Movie", Some(2026))
        };

        for literal in [by_its_title, by_its_original_title] {
            let found = [literal.clone(), famous.clone()];

            let (best, _) = pick_best(&q, &found).expect("a match");

            assert_eq!(best.tmdb_id, literal.tmdb_id);
        }
    }

    #[test]
    fn score_stays_within_bounds() {
        let q = Query {
            title: "X",
            year: Some(2022),
        };
        let s = score(
            &q,
            &Candidate {
                votes: u32::MAX,
                ..cand(1, "Y", Some(1900))
            },
        );
        assert!((0.0..=1.0).contains(&s), "score {s} out of range");
    }
}
