use super::*;
use crate::db::{Engagement, TitleFacts};
use crate::services::reco::catalog::test_support::film;
use crate::services::reco::genre::{COMEDY, HORROR};
use crate::services::reco::learn::DAY;
use crate::services::reco::{Catalog, Traits};

const NOW: i64 = 20_000 * DAY;

struct Seen {
    catalog: Catalog,
    history: HashMap<String, Engagement>,
    vectors: HashMap<String, f32>,
    household: HashMap<String, f32>,
    trending: HashMap<String, f32>,
    asked: HashMap<String, bool>,
    shown: HashMap<String, u32>,
}

fn seen(facts: Vec<TitleFacts>) -> Seen {
    Seen {
        catalog: Catalog::build_with(facts, &Traits::BESIDE),
        history: HashMap::new(),
        vectors: HashMap::new(),
        household: HashMap::new(),
        trending: HashMap::new(),
        asked: HashMap::new(),
        shown: HashMap::new(),
    }
}

impl Seen {
    fn after(mut self, id: &str, engagement: Engagement) -> Self {
        self.history.insert(id.to_string(), engagement);
        self
    }

    fn says(&self, signal: Signal) -> Vec<f32> {
        let sight = Sight {
            taste: &Taste::read(&self.catalog, &self.history, NOW),
            habits: &Habits::read(&self.catalog, &self.history, NOW),
            vectors: &self.vectors,
            household: &self.household,
            trending: &self.trending,
            asked: &self.asked,
            shown: &self.shown,
            now: NOW,
        };
        let pool: Vec<&Title> = self.catalog.titles.iter().collect();
        let readings = sight.read(&pool);
        readings
            .iter()
            .map(|reading| reading[signal as usize])
            .collect()
    }
}

fn finished() -> Engagement {
    Engagement {
        started: 1,
        finished: 1,
        last_at: NOW,
        ..Engagement::default()
    }
}

fn close(told: &[f32], wanted: &[f32]) -> bool {
    told.len() == wanted.len() && told.iter().zip(wanted).all(|(a, b)| (a - b).abs() < 1e-3)
}

#[test]
fn a_taste_is_read_apart_by_what_a_title_shares_with_it() {
    let facts = vec![
        film("seen", &[HORROR], &["Sigourney Weaver"], "Ridley Scott"),
        film("same genre", &[HORROR], &[], ""),
        film("same actor", &[COMEDY], &["Sigourney Weaver"], ""),
        film("same director", &[COMEDY], &[], "Ridley Scott"),
    ];
    let seen = seen(facts).after("seen", finished());

    let first_of = |signal| {
        let told = seen.says(signal);
        (1..4).max_by(|a, b| told[*a].total_cmp(&told[*b])).unwrap()
    };

    assert_eq!(
        [Signal::Genres, Signal::Cast, Signal::Directors].map(first_of),
        [1, 2, 3]
    );
}

#[test]
fn the_shares_of_a_taste_span_one_from_the_worst_fit_to_the_best() {
    let facts = vec![
        film("seen", &[HORROR], &[], ""),
        film("far", &[COMEDY], &[], ""),
    ];
    let seen = seen(facts).after("seen", finished());

    let whole: Vec<f32> = (0..2)
        .map(|n| KINDS.iter().map(|(signal, _)| seen.says(*signal)[n]).sum())
        .collect();

    assert!((whole[0] - whole[1] - 1.0).abs() < 1e-3, "{whole:?}");
}

#[test]
fn a_title_with_no_embedding_stands_in_the_middle_of_those_that_have_one() {
    let mut seen = seen(
        ["a", "b", "c", "none"]
            .map(|id| film(id, &[], &[], ""))
            .to_vec(),
    );
    seen.vectors = [("a", 0.1), ("b", 0.2), ("c", 0.6)]
        .map(|(id, v)| (id.to_string(), v))
        .into();

    let told = seen.says(Signal::Embeddings);

    assert!(close(&told, &[0.0, 0.2, 1.0, 0.4]), "{told:?}");
}

#[test]
fn the_newer_a_title_is_the_more_it_counts_by_its_days_and_by_its_year() {
    let day = |id: &str, days: i64, year| TitleFacts {
        added_at: NOW - days * DAY,
        year: Some(year),
        ..film(id, &[], &[], "")
    };
    let seen = seen(vec![
        day("a", 0, 2024),
        day("b", 4, 2021),
        day("c", 30, 1990),
        day("d", 180, 1950),
    ]);

    let [just_in, fresh, lately, released] = [
        Signal::JustIn,
        Signal::Fresh,
        Signal::Lately,
        Signal::Released,
    ]
    .map(|signal| seen.says(signal));

    assert!(
        close(&just_in[..2], &[1.0, 0.5])
            && close(&fresh[2..3], &[0.5])
            && close(&lately[3..], &[0.5])
    );
    assert!(
        released.windows(2).all(|pair| pair[0] > pair[1]),
        "{released:?}"
    );
}

#[test]
fn the_time_of_year_is_read_from_the_day_the_viewer_looks() {
    let christmas = TitleFacts {
        keywords: vec!["christmas".into()],
        ..film("a", &[COMEDY], &[], "")
    };
    let seen = seen(vec![
        christmas,
        film("b", &[HORROR], &[], ""),
        film("c", &[COMEDY], &[], ""),
    ]);

    let told = seen.says(Signal::Season);

    assert!(close(&told, &[-1.0, 0.5, 0.0]), "{told:?}");
}

#[test]
fn what_people_and_the_household_did_with_a_title_is_read_for_that_title_alone() {
    let liked = TitleFacts {
        rating: Some(8.0),
        votes: Some(30_000),
        ..film("one", &[], &[], "")
    };
    let saved = Engagement {
        listed: true,
        last_at: NOW,
        ..Engagement::default()
    };
    let mut seen = seen(vec![
        liked,
        film("two", &[], &[], ""),
        film("three", &[], &[], ""),
    ])
    .after("two", saved);
    seen.household = [("two".to_string(), 0.7)].into();
    seen.trending = [("three".to_string(), 0.5)].into();
    seen.asked = [("one".to_string(), true), ("three".to_string(), false)].into();
    seen.shown = [
        ("one".to_string(), 14),
        ("two".to_string(), 1),
        ("three".to_string(), 90),
    ]
    .into();

    let told = |signal| seen.says(signal);

    assert!(close(&told(Signal::Rating), &[0.8, 0.55, 0.55]));
    assert!(close(&told(Signal::Votes), &[1.0, 0.0, 0.0]));
    assert!(close(&told(Signal::Household), &[0.0, 0.7, 0.0]));
    assert!(close(&told(Signal::Trending), &[0.0, 0.0, 0.5]));
    assert!(close(&told(Signal::Saved), &[0.0, 1.0, 0.0]));
    assert!(close(&told(Signal::AskedFor), &[1.0, 0.0, 0.0]));
    assert!(close(&told(Signal::AskedByAnother), &[0.0, 0.0, 1.0]));
    assert!(close(&told(Signal::Shown), &[1.0, 0.256, 1.0]));
}
