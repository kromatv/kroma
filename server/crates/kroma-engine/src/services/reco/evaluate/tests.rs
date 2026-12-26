use super::*;
use crate::db::{Viewing, ViewingEvent};
use crate::services::reco::catalog::test_support::film;
use crate::services::reco::genre::{ADVENTURE, COMEDY, SCIENCE_FICTION};

fn library() -> Vec<TitleFacts> {
    let mut facts: Vec<_> = (1..=4)
        .map(|n| film(&format!("dune{n}"), &[SCIENCE_FICTION], &["Rebecca Ferguson"], "Denis Villeneuve"))
        .collect();
    facts.extend((1..=30).map(|n| film(&format!("comedy{n}"), &[COMEDY], &[], "")));
    facts
}

fn sagas() -> Vec<TitleFacts> {
    let mut facts: Vec<_> = ["one", "two", "three"]
        .into_iter()
        .map(|part| TitleFacts {
            collection: Some(42),
            ..film(&format!("dune{part}"), &[ADVENTURE], &[part], part)
        })
        .collect();
    facts[2].added_at = 101 * DAY + 1;
    facts.extend((1..=60).map(|n| film(&format!("trip{n}"), &[ADVENTURE], &[], "")));
    facts
}

fn recommended() -> Vec<TitleFacts> {
    let mut facts = vec![
        TitleFacts { tmdb_id: Some(1), also_liked: vec![2], ..film("arrival", &[ADVENTURE], &["Amy Adams"], "Denis Villeneuve") },
        TitleFacts { tmdb_id: Some(2), rating: Some(3.0), ..film("contact", &[ADVENTURE], &[], "") },
    ];
    facts.extend((1..=60).map(|n| film(&format!("trip{n}"), &[ADVENTURE], &[], "")));
    facts
}

fn variant<'r>(report: &'r Report, name: &str) -> &'r Score {
    &report.scores.iter().find(|(variant, _)| variant.name == name).unwrap().1
}

fn finished(title: &str, at: i64) -> ViewingEvent {
    ViewingEvent {
        user_id: "ana".into(),
        title: title.into(),
        item: title.into(),
        at,
        what: Viewing::Progress { finished: true, ratio: 1.0 },
    }
}

fn saga() -> Vec<ViewingEvent> {
    vec![finished("dune1", 100 * DAY), finished("dune2", 101 * DAY), finished("dune3", 102 * DAY)]
}

fn report(library: &[TitleFacts], events: &[ViewingEvent], targets: &[Target]) -> Report {
    let vectors = VectorCache::new();
    let replay = Replay { library, events, asked: &[], shown: &[], vectors: &vectors };
    replay.run(targets, |_, _| true)
}

fn home(report: &Report) -> &Score {
    &report.scores[0].1
}

#[test]
fn a_viewer_who_keeps_to_one_director_finds_the_next_film_in_the_row() {
    let library = library();
    let events = saga();
    let targets = replay::targets(&events, 101 * DAY);

    let report = report(&library, &events, &targets);

    assert_eq!((report.viewers, report.library), (1, 34));
    assert_eq!((home(&report).replays, home(&report).hits), (2, 2));
    assert!(home(&report).reciprocal_rank() >= 0.5, "{}", home(&report).reciprocal_rank());
    assert!(home(&report).variety() > 0.0);
    assert!(home(&report).coverage(report.library) > 0.5);
}

#[test]
fn a_title_the_library_did_not_hold_yet_is_not_replayed() {
    let mut late = film("dune2", &[SCIENCE_FICTION], &[], "Denis Villeneuve");
    late.added_at = 200 * DAY;
    let library = vec![film("dune1", &[SCIENCE_FICTION], &[], "Denis Villeneuve"), late];
    let events = saga();
    let targets = replay::targets(&events, 101 * DAY);

    let report = report(&library, &events, &targets);

    assert_eq!(home(&report).replays, 0);
    assert_eq!(
        (home(&report).hit_rate(), home(&report).reciprocal_rank(), home(&report).variety()),
        (0.0, 0.0, 0.0)
    );
}

#[test]
fn a_replay_ends_where_its_caller_says_so() {
    let library = library();
    let events = saga();
    let targets = replay::targets(&events, 101 * DAY);
    let vectors = VectorCache::new();
    let replay = Replay { library: &library, events: &events, asked: &[], shown: &[], vectors: &vectors };
    let mut seen = Vec::new();

    let report = replay.run(&targets, |done, total| {
        seen.push((done, total));
        false
    });

    assert_eq!(seen, [(1, 2)]);
    assert_eq!(home(&report).replays, 1);
}

#[test]
fn the_report_leads_with_what_it_measured_then_sets_each_variant_against_the_home() {
    let library = library();
    let events = saga();
    let targets = replay::targets(&events, 101 * DAY);

    let lines = report(&library, &events, &targets).lines(180);

    assert_eq!(lines.len(), 1 + VARIANTS.len());
    assert!(lines[0].starts_with("2 titles first watched by 1 viewers over the last 180 days"), "{}", lines[0]);
    assert!(lines[1].starts_with("home: For You held 100.0% of them, mean"), "{}", lines[1]);
    assert!(lines[2..].iter().all(|line| line.contains("points against the home, ") && line.contains(" titles placed higher and ")));
    assert!(!lines.iter().any(|line| line.contains("NaN")));
}

#[test]
fn counting_sagas_puts_the_next_part_first_when_nothing_else_tells_it_apart() {
    let library = sagas();
    let events = vec![finished("duneone", 100 * DAY), finished("dunetwo", 101 * DAY), finished("dunethree", 102 * DAY)];
    let targets = replay::targets(&events, 101 * DAY);

    let report = report(&library, &events, &targets);

    let with_sagas = variant(&report, "with sagas");
    assert_eq!((with_sagas.replays, with_sagas.hits), (2, 2));
    assert!((with_sagas.reciprocal_rank() - 1.0).abs() < 1e-9, "{}", with_sagas.reciprocal_rank());
    assert!(with_sagas.reciprocal_rank() > home(&report).reciprocal_rank());
    assert_eq!(with_sagas.moved(home(&report)).1, 0);
    assert!(with_sagas.moved(home(&report)).0 >= 1);
}

#[test]
fn counting_tmdb_s_similar_titles_puts_the_one_it_recommends_first_even_when_poorly_rated() {
    let library = recommended();
    let events = vec![finished("arrival", 100 * DAY), finished("contact", 102 * DAY)];
    let targets = replay::targets(&events, 101 * DAY);

    let report = report(&library, &events, &targets);

    let similar = variant(&report, "with TMDB's similar titles");
    assert_eq!((similar.replays, similar.hits), (1, 1));
    assert!((similar.reciprocal_rank() - 1.0).abs() < 1e-9, "{}", similar.reciprocal_rank());
    assert_eq!(home(&report).hits, 0);
}

#[test]
fn a_variant_counts_the_titles_it_placed_higher_and_lower_than_the_home_and_skips_ties() {
    let home = Score { places: vec![2, 5, 1, 0], ..Score::default() };
    let variant = Score { places: vec![0, 5, 3, 0], ..Score::default() };

    assert_eq!(variant.moved(&home), (1, 1));
    assert_eq!(home.moved(&home), (0, 0));
}

#[test]
fn a_report_with_no_variant_has_nothing_to_say() {
    let report = Report { viewers: 0, library: 0, scores: Vec::new() };

    assert!(report.lines(180).is_empty());
}

#[test]
fn a_row_is_as_varied_as_the_share_of_genres_its_titles_do_not_have_in_common() {
    let catalog = Catalog::build(vec![
        film("a", &[COMEDY], &[], ""),
        film("b", &[COMEDY], &[], ""),
        film("c", &[ADVENTURE], &[], ""),
    ]);
    let row: Vec<&Title> = catalog.titles.iter().collect();

    assert_eq!(variety(&row), Some(2.0 / 3.0));
    assert_eq!(variety(&row[..1]), None);
}

#[test]
fn a_title_added_the_very_moment_it_was_watched_is_replayed() {
    let mut library = library();
    library[1].added_at = 101 * DAY;
    let events = saga();
    let targets = replay::targets(&events, 101 * DAY);

    assert_eq!(home(&report(&library, &events, &targets)).replays, 2);
}
