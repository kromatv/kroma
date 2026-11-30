use super::*;
use crate::db::Engagement;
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
