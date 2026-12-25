use super::*;
use crate::db::{Engagement, TitleFacts};
use crate::services::reco::catalog::test_support::film;
use crate::services::reco::catalog::Catalog;
use crate::services::reco::genre::{COMEDY, HORROR, SCIENCE_FICTION};

const NOW: i64 = 1_800_000_000;

fn taste_for(catalog: &Catalog, finished: &[&str]) -> Taste {
    let history = finished
        .iter()
        .map(|id| {
            (
                id.to_string(),
                Engagement { started: 1, finished: 1, plays: 1, last_at: NOW, ..Engagement::default() },
            )
        })
        .collect();
    Taste::read(catalog, &history, NOW)
}

fn ids(ranked: &[Scored]) -> Vec<String> {
    ranked.iter().map(|s| s.title.facts.id.clone()).collect()
}

fn signals<'a>(taste: &'a Taste, none: &'a HashMap<String, f32>) -> Signals<'a> {
    Signals { taste, vectors: none, social: none, now: NOW, salt: 7, weights: Weights::HOME }
}

#[test]
fn what_fits_the_taste_comes_before_what_does_not() {
    let catalog = Catalog::build(vec![
        film("seen", &[HORROR], &[], "Ari Aster"),
        film("kin", &[HORROR], &[], "Ari Aster"),
        film("far", &[COMEDY], &[], "Somebody"),
        film("far2", &[COMEDY], &[], ""),
    ]);
    let taste = taste_for(&catalog, &["seen"]);
    let none = HashMap::new();
    let pool = catalog.titles.iter().filter(|t| t.facts.id != "seen");

    let ranked = rank(&signals(&taste, &none), pool);

    assert_eq!(ids(&ranked)[0], "kin");
}

#[test]
fn with_no_history_the_better_rated_and_the_newer_lead() {
    let mut acclaimed = film("acclaimed", &[COMEDY], &[], "");
    acclaimed.rating = Some(8.8);
    let mut panned = film("panned", &[COMEDY], &[], "");
    panned.rating = Some(3.1);
    let catalog = Catalog::build(vec![acclaimed, panned]);
    let taste = taste_for(&catalog, &[]);
    let none = HashMap::new();

    let ranked = rank(&signals(&taste, &none), &catalog.titles);

    assert_eq!(ids(&ranked), ["acclaimed", "panned"]);
}

#[test]
fn with_no_history_a_title_added_this_month_leads_an_older_one_rated_twice_as_well() {
    let mut new = film("new", &[COMEDY], &[], "");
    (new.rating, new.added_at) = (Some(4.5), NOW - 30 * 86_400);
    let mut old = film("old", &[COMEDY], &[], "");
    (old.rating, old.added_at) = (Some(9.0), NOW - 900 * 86_400);
    let catalog = Catalog::build(vec![new, old]);
    let taste = taste_for(&catalog, &[]);
    let none = HashMap::new();

    let ranked = rank(&signals(&taste, &none), &catalog.titles);

    assert_eq!(ids(&ranked), ["new", "old"]);
}

#[test]
fn a_title_added_today_in_the_genre_a_viewer_watched_leads_an_old_one_by_the_same_director() {
    let mut kin = film("kin", &[HORROR], &[], "Ari Aster");
    kin.added_at = NOW - 900 * 86_400;
    let mut cousin = film("cousin", &[HORROR], &[], "Somebody");
    cousin.added_at = NOW;
    let mut far = film("far", &[COMEDY], &[], "Nobody");
    far.added_at = NOW - 900 * 86_400;
    let catalog = Catalog::build(vec![film("seen", &[HORROR], &[], "Ari Aster"), kin, cousin, far]);
    let taste = taste_for(&catalog, &["seen"]);
    let none = HashMap::new();
    let pool = catalog.titles.iter().filter(|t| t.facts.id != "seen");

    let ranked = rank(&signals(&taste, &none), pool);

    assert_eq!(ids(&ranked), ["cousin", "kin", "far"]);
}

#[test]
fn a_rating_few_people_gave_yields_to_a_lower_one_many_gave_once_votes_count() {
    let mut hyped = film("hyped", &[COMEDY], &[], "");
    (hyped.rating, hyped.votes) = (Some(9.0), Some(12));
    let mut proven = film("proven", &[COMEDY], &[], "");
    (proven.rating, proven.votes) = (Some(8.1), Some(20_000));
    let catalog = Catalog::build(vec![hyped, proven]);
    let taste = taste_for(&catalog, &[]);
    let none = HashMap::new();
    let with = |weights| ids(&rank(&Signals { weights, ..signals(&taste, &none) }, &catalog.titles));

    assert_eq!(with(Weights::HOME), ["hyped", "proven"]);
    assert_eq!(with(Weights { prior_votes: 300.0, ..Weights::HOME }), ["proven", "hyped"]);
}

#[test]
fn what_tmdb_recommends_beside_a_liked_title_is_lifted_once_it_counts() {
    let mut seen = film("seen", &[COMEDY], &[], "");
    (seen.tmdb_id, seen.also_liked) = (Some(1), vec![2]);
    let mut next = film("next", &[COMEDY], &[], "");
    (next.tmdb_id, next.rating) = (Some(2), Some(6.0));
    let mut other = film("other", &[COMEDY], &[], "");
    (other.tmdb_id, other.rating) = (Some(3), Some(8.0));
    let catalog = Catalog::build(vec![seen, next, other]);
    let taste = taste_for(&catalog, &["seen"]);
    let none = HashMap::new();
    let pool = || catalog.titles.iter().filter(|t| t.facts.id != "seen");
    let with = |weights| ids(&rank(&Signals { weights, ..signals(&taste, &none) }, pool()));

    assert_eq!(with(Weights::HOME), ["other", "next"]);
    assert_eq!(with(Weights { similar: 0.15, ..Weights::HOME }), ["next", "other"]);
}

#[test]
fn what_was_watched_these_two_weeks_is_lifted_over_an_older_habit_once_it_counts() {
    let mut library: Vec<_> = (0..6).map(|n| film(&format!("old-{n}"), &[HORROR], &[], "")).collect();
    library.extend([film("new-1", &[COMEDY], &[], ""), film("new-2", &[COMEDY], &[], "")]);
    library.extend([film("scary", &[HORROR], &[], ""), film("funny", &[COMEDY], &[], "")]);
    let catalog = Catalog::build(library);
    let finished = |days_ago: i64| Engagement {
        started: 1,
        finished: 1,
        plays: 1,
        last_at: NOW - days_ago * 86_400,
        ..Engagement::default()
    };
    let mut history: HashMap<String, Engagement> = (0..6).map(|n| (format!("old-{n}"), finished(200))).collect();
    history.extend([("new-1".to_string(), finished(3)), ("new-2".to_string(), finished(4))]);
    let taste = Taste::read(&catalog, &history, NOW);
    let none = HashMap::new();
    let pool = || ["scary", "funny"].map(|id| catalog.get(id).unwrap());
    let with = |weights| ids(&rank(&Signals { weights, ..signals(&taste, &none) }, pool()));

    assert_eq!(with(Weights::HOME), ["scary", "funny"]);
    assert_eq!(with(Weights { recent: 1.0, ..Weights::HOME }), ["funny", "scary"]);
}

#[test]
fn a_title_squarely_in_one_interest_beats_a_blend_of_two_once_interests_count() {
    let horror: Vec<String> = (0..6).map(|n| format!("h{n}")).collect();
    let comedy: Vec<String> = (0..3).map(|n| format!("c{n}")).collect();
    let mut library: Vec<_> = horror.iter().map(|id| film(id, &[HORROR], &[], "")).collect();
    library.extend(comedy.iter().map(|id| film(id, &[COMEDY], &[], "")));
    library.extend([film("blend", &[HORROR, COMEDY], &[], ""), film("comedy", &[COMEDY], &[], "")]);
    let catalog = Catalog::build(library);
    let liked: Vec<&str> = horror.iter().chain(&comedy).map(String::as_str).collect();
    let taste = taste_for(&catalog, &liked);
    let none = HashMap::new();
    let pool = || ["blend", "comedy"].map(|id| catalog.get(id).unwrap());
    let with = |weights| ids(&rank(&Signals { weights, ..signals(&taste, &none) }, pool()));

    assert_eq!(with(Weights::HOME), ["blend", "comedy"]);
    assert_eq!(with(Weights { taste: 0.0, interests: 0.5, ..Weights::HOME }), ["comedy", "blend"]);
}

#[test]
fn a_saved_title_is_lifted_among_equals() {
    let catalog = Catalog::build(vec![film("a", &[COMEDY], &[], ""), film("b", &[COMEDY], &[], "")]);
    let history = HashMap::from([(
        "b".to_string(),
        Engagement { listed: true, last_at: NOW, ..Engagement::default() },
    )]);
    let taste = Taste::read(&catalog, &history, NOW);
    let none = HashMap::new();

    let ranked = rank(&signals(&taste, &none), &catalog.titles);

    assert_eq!(ids(&ranked)[0], "b");
}

#[test]
fn the_same_viewer_gets_the_same_order_all_day_and_another_tomorrow() {
    let titles: Vec<_> = (0..40).map(|n| film(&format!("t{n}"), &[COMEDY], &[], "")).collect();
    let catalog = Catalog::build(titles);
    let taste = taste_for(&catalog, &[]);
    let none = HashMap::new();
    let on = |salt| {
        ids(&rank(
            &Signals { taste: &taste, vectors: &none, social: &none, now: NOW, salt, weights: Weights::HOME },
            &catalog.titles,
        ))
    };

    assert_eq!(on(salt("u1", 100)), on(salt("u1", 100)));
    assert_ne!(on(salt("u1", 100)), on(salt("u1", 101)));
    assert_ne!(on(salt("u1", 100)), on(salt("u2", 100)));
}

#[test]
fn a_row_alternates_genres_instead_of_running_one() {
    let catalog = Catalog::build(vec![
        film("h1", &[HORROR], &[], ""),
        film("h2", &[HORROR], &[], ""),
        film("h3", &[HORROR], &[], ""),
        film("c1", &[COMEDY], &[], ""),
        film("s1", &[SCIENCE_FICTION], &[], ""),
    ]);
    let score = |id: &str, score| Scored { title: catalog.get(id).unwrap(), score };
    let ranked = [
        score("h1", 0.90),
        score("h2", 0.89),
        score("h3", 0.88),
        score("c1", 0.84),
        score("s1", 0.83),
    ];

    let row: Vec<&str> = spread(&ranked, 4).iter().map(|t| t.facts.id.as_str()).collect();

    assert_eq!(row, ["h1", "c1", "s1", "h2"]);
}

#[test]
fn a_far_better_title_is_not_held_back_for_variety() {
    let catalog = Catalog::build(vec![
        film("h1", &[HORROR], &[], ""),
        film("h2", &[HORROR], &[], ""),
        film("c1", &[COMEDY], &[], ""),
    ]);
    let score = |id: &str, score| Scored { title: catalog.get(id).unwrap(), score };
    let ranked = [score("h1", 0.9), score("h2", 0.85), score("c1", 0.4)];

    let row: Vec<&str> = spread(&ranked, 3).iter().map(|t| t.facts.id.as_str()).collect();

    assert_eq!(row, ["h1", "h2", "c1"]);
}

#[test]
fn what_a_like_minded_viewer_watched_is_scored_and_a_stranger_s_is_not() {
    let play = |user: &str, title: &str| (user.to_string(), title.to_string());
    let plays = vec![
        play("me", "a"),
        play("me", "b"),
        play("twin", "a"),
        play("twin", "b"),
        play("twin", "c"),
        play("stranger", "z"),
    ];

    let scores = cowatched(&plays, "me");

    assert_eq!(scores.get("c").copied(), Some(1.0));
    assert!(!scores.contains_key("z"));
    assert!(!scores.contains_key("a"), "what I watched is not news to me");
    assert!(cowatched(&plays, "nobody").is_empty());
}

const EVERY_SIGNAL: Weights = Weights {
    taste: 0.5,
    recent: 0.25,
    interests: 0.125,
    quality: 0.0625,
    vector: 0.3,
    social: 0.2,
    fresh: 0.4,
    similar: 0.1,
    saved: 0.08,
    sway: 0.0,
    prior_votes: 0.0,
};

fn close(a: f32, b: f32) -> bool {
    (a - b).abs() < 1e-5
}

#[test]
fn a_score_is_the_mean_of_what_is_known_of_a_title_each_signal_at_its_weight() {
    let catalog = Catalog::build(vec![TitleFacts {
        rating: Some(8.0),
        added_at: NOW - 30 * 86_400,
        ..film("a", &[COMEDY], &[], "")
    }]);
    let mut taste = taste_for(&catalog, &[]);
    taste.similar.insert("a".to_string(), 1.0);
    let (vectors, social) = ([("a".to_string(), 0.6)].into(), [("a".to_string(), 0.5)].into());
    let fit = Fit { taste: 0.4, recent: 0.9, interest: 0.25 };
    let spans = Spans {
        taste: Some((0.2, 0.4)),
        recent: None,
        interest: Some((0.0, 0.5)),
        vector: Some((0.2, 0.8)),
    };
    let of = |taste: &Taste, weights: Weights| {
        let signals = Signals { taste, vectors: &vectors, social: &social, now: NOW, salt: 7, weights };
        score(&signals, &spans, (&catalog.titles[0], &fit))
    };
    let known = 0.0625 * 0.8 + 0.4 * 0.5 + 0.2 * 0.5 + 0.1 + (0.5 + 0.125 + 0.3) * 0.5;
    let mean = known / (0.0625 + 0.4 + 0.2 + 0.1 + 0.5 + 0.125 + 0.3);

    assert!(close(of(&taste, EVERY_SIGNAL), mean));
    let swayed = of(&taste, Weights { sway: 1.0, ..EVERY_SIGNAL });
    assert!(close(swayed, mean * (0.5 + sway(7, "a"))));
    taste.saved.insert("a".to_string());
    assert!(close(of(&taste, EVERY_SIGNAL), mean + 0.08));
}

#[test]
fn a_signal_counts_once_two_titles_differ_by_it() {
    let of = |values: &[f32]| span(values.iter().copied());

    assert_eq!(of(&[0.25, 0.75]), Some((0.25, 0.5)));
    assert_eq!(of(&[0.5]), None);
    assert_eq!(of(&[0.5, 0.5]), None);
    assert_eq!(of(&[0.0, f32::EPSILON]), None);
}

#[test]
fn a_rating_weighs_as_much_as_the_votes_behind_it() {
    let rated = |rating: Option<f32>, votes: Option<u32>, prior: f32| {
        let title = TitleFacts { rating, votes, ..film("a", &[], &[], "") };
        trusted(&Catalog::build(vec![title]).titles[0], prior)
    };

    assert!(close(rated(Some(9.0), Some(30), 10.0), (30.0 * 0.9 + 10.0 * 0.65) / 40.0));
    assert!(close(rated(Some(9.0), Some(30), 0.0), 0.9));
    assert!(close(rated(Some(9.0), None, 10.0), 0.9));
    assert!(close(rated(None, Some(30), 10.0), UNRATED));
}

#[test]
fn a_title_is_half_as_fresh_after_a_month_and_not_at_all_without_a_day() {
    assert_eq!(freshness(NOW, NOW), 1.0);
    assert_eq!(freshness(NOW + 86_400, NOW), 1.0);
    assert!(close(freshness(NOW - 30 * 86_400, NOW), 0.5));
    assert_eq!(freshness(0, NOW), 0.0);
}

#[test]
fn a_closer_viewer_counts_for_more_than_one_with_less_in_common() {
    let plays: Vec<(String, String)> = ["me a", "me b", "near a", "near b", "near c", "far a", "far d"]
        .iter()
        .filter_map(|play| play.split_once(' '))
        .map(|(user, title)| (user.to_string(), title.to_string()))
        .collect();

    let scores = cowatched(&plays, "me");

    assert_eq!(scores["c"], 1.0);
    assert!(close(scores["d"], 0.5 / (2.0 / 6.0f32.sqrt())));
}

#[test]
fn the_first_of_a_ranking_scores_one_and_the_last_one_share_of_it() {
    let ranked = by_place(["a", "b", "c", "d"].map(String::from).to_vec());

    let scores: Vec<f32> = ranked.map(|(_, score)| score).collect();

    assert_eq!(scores, [1.0, 0.75, 0.5, 0.25]);
    assert_eq!(by_place(Vec::new()).count(), 0);
}

#[test]
fn two_titles_share_the_genres_they_have_in_common_out_of_all_they_have() {
    let catalog = Catalog::build(vec![
        film("a", &[COMEDY, HORROR], &[], ""),
        film("b", &[HORROR, SCIENCE_FICTION], &[], ""),
        film("c", &[], &[], ""),
    ]);
    let title = |id: &str| catalog.get(id).unwrap();

    assert!(close(shared_genres(title("a"), title("b")), 1.0 / 3.0));
    assert_eq!(shared_genres(title("c"), title("c")), 0.0);
}

#[test]
fn scores_are_measured_against_the_highest_and_stay_at_nothing_when_none_has_any() {
    let of = |a: f32, b: f32| {
        let top = to_top([("a".to_string(), a), ("b".to_string(), b)].into());
        (top["a"], top["b"])
    };

    assert_eq!(of(4.0, 1.0), (1.0, 0.25));
    assert_eq!(of(0.0, 0.0), (0.0, 0.0));
}

#[test]
fn a_rating_nobody_voted_for_stands_as_it_is() {
    let title = TitleFacts { rating: Some(9.0), votes: Some(0), ..film("a", &[], &[], "") };

    assert!(close(trusted(&Catalog::build(vec![title]).titles[0], 0.0), 0.9));
}
