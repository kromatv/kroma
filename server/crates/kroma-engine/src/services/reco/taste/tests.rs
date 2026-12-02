use super::*;
use crate::services::reco::catalog::test_support::{film, series};
use crate::services::reco::genre::{COMEDY, HORROR, SCIENCE_FICTION};

const NOW: i64 = 1_800_000_000;

fn finished(days_ago: i64) -> Engagement {
    Engagement {
        started: 1,
        finished: 1,
        plays: 1,
        last_at: NOW - days_ago * DAY,
        ..Engagement::default()
    }
}

fn sampled(ratio: f32, days_ago: i64) -> Engagement {
    Engagement {
        started: 1,
        furthest: ratio,
        plays: 1,
        last_at: NOW - days_ago * DAY,
        ..Engagement::default()
    }
}

#[test]
fn finishing_counts_for_a_film_and_replaying_it_counts_for_more() {
    let once = weight(&finished(0), false, NOW);
    let twice = weight(&Engagement { plays: 3, ..finished(0) }, false, NOW);

    assert_eq!(once, 1.0);
    assert!(twice > once);
}

#[test]
fn a_film_dropped_in_its_first_minutes_counts_against_once_it_is_left_alone() {
    assert_eq!(weight(&sampled(0.05, 0), false, NOW), 0.0, "still tonight's film");
    assert!(weight(&sampled(0.05, 5), false, NOW) < 0.0);
    assert!(weight(&sampled(0.6, 5), false, NOW) > 0.0, "most of it was watched");
}

#[test]
fn a_season_says_more_than_an_episode_and_never_more_than_the_ceiling() {
    let episodes = |n| weight(&Engagement { started: n, finished: n, last_at: NOW, ..Engagement::default() }, true, NOW);

    assert!(episodes(1) < episodes(3) && episodes(3) < episodes(10));
    assert!(episodes(100) <= SHOW_CEILING);
    assert!(weight(&sampled(0.3, 30), true, NOW) < 0.0, "one episode started, then nothing");
}

#[test]
fn an_old_favourite_fades_without_vanishing() {
    let fresh = weight(&finished(0), false, NOW);
    let old = weight(&finished(720), false, NOW);

    assert!(old < fresh * 0.5);
    assert!(old >= FADED_FLOOR - 1e-4);
}

#[test]
fn a_saved_title_counts_for_the_taste_and_stays_recommendable() {
    let catalog = Catalog::build(vec![film("a", &[HORROR], &[], "")]);
    let history = HashMap::from([(
        "a".to_string(),
        Engagement { listed: true, last_at: NOW, ..Engagement::default() },
    )]);

    let taste = Taste::read(&catalog, &history, NOW);

    assert!(!taste.is_blank());
    assert!(taste.saved.contains("a"));
    assert!(!taste.seen.contains("a"));
}

#[test]
fn not_being_interested_counts_against_a_title_twice_as_much_as_dropping_it() {
    let dropped = weight(&sampled(0.05, 3), false, NOW);
    let refused = weight(&Engagement { reaction: Some(Reaction::NotForMe), last_at: NOW - 3 * DAY, ..Engagement::default() }, false, NOW);

    assert!(dropped < 0.0);
    assert!((refused - 2.0 * dropped).abs() < 1e-6);
}

#[test]
fn a_title_the_viewer_is_not_interested_in_is_never_offered_and_never_liked_even_once_finished() {
    let catalog = Catalog::build(vec![film("a", &[HORROR], &[], "")]);
    let history = HashMap::from([("a".to_string(), Engagement { reaction: Some(Reaction::NotForMe), ..finished(0) })]);

    let taste = Taste::read(&catalog, &history, NOW);

    assert!(taste.seen.contains("a"));
    assert!(taste.liked.is_empty());
    assert!(taste.affinity(catalog.get("a").unwrap()) < 0.0);
}

fn reacted(reaction: Reaction) -> Engagement {
    Engagement { reaction: Some(reaction), last_at: NOW, ..Engagement::default() }
}

#[test]
fn liking_a_title_counts_as_finishing_it_and_loving_it_as_watching_it_again() {
    let liked = weight(&reacted(Reaction::Like), false, NOW);
    let loved = weight(&reacted(Reaction::Love), false, NOW);

    assert_eq!(liked, weight(&finished(0), false, NOW));
    assert_eq!(loved, weight(&Engagement { plays: 2, ..finished(0) }, false, NOW));
}

#[test]
fn a_like_outweighs_a_drop_and_a_love_outweighs_a_binged_show() {
    let dropped_then_liked = Engagement { reaction: Some(Reaction::Like), ..sampled(0.05, 0) };
    let binged = Engagement { started: 10, finished: 10, plays: 10, last_at: NOW, ..Engagement::default() };

    assert_eq!(weight(&dropped_then_liked, false, NOW), 1.0);
    assert!(weight(&reacted(Reaction::Love), true, NOW) > weight(&binged, true, NOW));
}

#[test]
fn a_title_loved_without_being_played_here_shapes_the_taste_and_is_never_offered() {
    let catalog = Catalog::build(vec![film("a", &[HORROR], &[], "")]);
    let history = HashMap::from([("a".to_string(), reacted(Reaction::Love))]);

    let taste = Taste::read(&catalog, &history, NOW);

    assert!(taste.seen.contains("a"));
    assert_eq!(taste.liked, [("a".to_string(), 1.5)]);
    assert!(taste.affinity(catalog.get("a").unwrap()) > 0.0);
}

#[test]
fn the_taste_fits_what_resembles_what_was_finished() {
    let catalog = Catalog::build(vec![
        film("watched", &[SCIENCE_FICTION], &["Amy Adams"], "Denis Villeneuve"),
        film("kin", &[SCIENCE_FICTION], &[], "Denis Villeneuve"),
        film("stranger", &[COMEDY], &[], "Somebody"),
        film("filler", &[COMEDY], &[], ""),
        film("more-sf", &[SCIENCE_FICTION], &[], ""),
        film("yet-more-sf", &[SCIENCE_FICTION], &[], ""),
    ]);
    let history = HashMap::from([("watched".to_string(), finished(1))]);

    let taste = Taste::read(&catalog, &history, NOW);
    let fit = |id: &str| taste.affinity(catalog.get(id).unwrap());

    assert!(fit("kin") > fit("stranger"));
    assert!(taste.seen.contains("watched"));
    assert_eq!(
        taste.strongest(catalog.get("kin").unwrap()),
        Some(&Feature::Director("denis villeneuve".into()))
    );
}

#[test]
fn a_dropped_genre_pulls_its_titles_down() {
    let catalog = Catalog::build(vec![
        film("liked", &[COMEDY], &[], ""),
        film("dropped", &[HORROR], &[], ""),
        film("more-horror", &[HORROR], &[], ""),
        film("more-comedy", &[COMEDY], &[], ""),
    ]);
    let history = HashMap::from([
        ("liked".to_string(), finished(1)),
        ("dropped".to_string(), sampled(0.05, 10)),
    ]);

    let taste = Taste::read(&catalog, &history, NOW);
    let fit = |id: &str| taste.affinity(catalog.get(id).unwrap());

    assert!(fit("more-horror") < 0.0);
    assert!(fit("more-comedy") > 0.0);
}

#[test]
fn one_film_is_not_a_leaning_and_two_are() {
    let catalog = Catalog::build(vec![
        film("a", &[HORROR], &[], ""),
        film("b", &[HORROR], &[], ""),
        film("c", &[COMEDY], &[], ""),
        series("d", &[SCIENCE_FICTION]),
    ]);
    let history = HashMap::from([
        ("a".to_string(), finished(1)),
        ("b".to_string(), finished(2)),
        ("c".to_string(), finished(3)),
    ]);

    let taste = Taste::read(&catalog, &history, NOW);
    let genres = taste.leanings(&catalog, 2, |f| matches!(f, Feature::Genre(_)));

    assert_eq!(genres.len(), 1);
    assert_eq!(genres[0].0, Feature::Genre(HORROR));
}

#[test]
fn the_recent_taste_follows_the_last_two_weeks_where_the_long_one_follows_the_years() {
    let catalog = Catalog::build(vec![
        film("old-1", &[HORROR], &[], ""),
        film("old-2", &[HORROR], &[], ""),
        film("old-3", &[HORROR], &[], ""),
        film("new", &[COMEDY], &[], ""),
        film("more-horror", &[HORROR], &[], ""),
        film("more-comedy", &[COMEDY], &[], ""),
    ]);
    let history = HashMap::from([
        ("old-1".to_string(), finished(200)),
        ("old-2".to_string(), finished(210)),
        ("old-3".to_string(), finished(220)),
        ("new".to_string(), finished(3)),
    ]);

    let taste = Taste::read(&catalog, &history, NOW);
    let title = |id: &str| catalog.get(id).unwrap();

    assert!(taste.affinity(title("more-horror")) > taste.affinity(title("more-comedy")));
    assert!(taste.recent_affinity(title("more-comedy")) > taste.recent_affinity(title("more-horror")));
}

#[test]
fn nothing_watched_these_two_weeks_leaves_the_recent_taste_blank() {
    let catalog = Catalog::build(vec![film("old", &[HORROR], &[], ""), film("more", &[HORROR], &[], "")]);
    let history = HashMap::from([("old".to_string(), finished(30))]);

    let taste = Taste::read(&catalog, &history, NOW);

    assert_eq!(taste.recent_affinity(catalog.get("more").unwrap()), 0.0);
    assert!(taste.affinity(catalog.get("more").unwrap()) > 0.0);
}

#[test]
fn a_title_fits_the_interest_it_belongs_to_better_than_the_blur_of_two() {
    let catalog = Catalog::build(vec![
        film("h1", &[HORROR], &[], ""),
        film("h2", &[HORROR], &[], ""),
        film("h3", &[HORROR], &[], ""),
        film("c1", &[COMEDY], &[], ""),
        film("c2", &[COMEDY], &[], ""),
        film("c3", &[COMEDY], &[], ""),
        film("more-horror", &[HORROR], &[], ""),
        film("more-comedy", &[COMEDY], &[], ""),
    ]);
    let history: HashMap<String, Engagement> =
        ["h1", "h2", "h3", "c1", "c2", "c3"].iter().map(|id| (id.to_string(), finished(1))).collect();

    let taste = Taste::read(&catalog, &history, NOW);
    let title = |id: &str| catalog.get(id).unwrap();

    assert!(taste.interest_affinity(title("more-horror")) > taste.affinity(title("more-horror")));
    assert!(taste.interest_affinity(title("more-comedy")) > taste.affinity(title("more-comedy")));
    assert_eq!(Taste::default().interest_affinity(title("more-horror")), 0.0);
}
