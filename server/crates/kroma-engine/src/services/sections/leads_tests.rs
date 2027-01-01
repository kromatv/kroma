use time::Weekday;

use super::context::{Context, PartOfDay};
use super::fixtures::{film, finish, ids_of, row, seed, seed_many, viewer, Film};
use super::{build_home, page, ArrangedHome, Grounds};
use crate::model::{Layout, Lead, LeadPerson, Section};
use crate::services::jobs::now_ms;
use crate::services::reco::genre::{COMEDY, HORROR};
use crate::state::SharedState;
use crate::test_support;

fn by_a_director(state: &SharedState, n: usize) {
    for i in 0..n {
        let id = format!("cm{i}");
        seed(state, Film { director: "Celine Marchand", ..film(&id, &[COMEDY]) });
    }
}

fn home_of_a_fan() -> (SharedState, String) {
    let state = test_support::test_state();
    by_a_director(&state, 9);
    seed_many(&state, "h", 14, &[HORROR]);
    let user = viewer(&state, "fan");
    for id in ["cm0", "cm1", "cm2"] {
        finish(&state, &user, id);
    }
    (state, user)
}

fn on_a_tuesday_evening(grounds: Grounds) -> Grounds {
    let ctx = Context {
        month: 3,
        weekday: Weekday::Tuesday,
        part_of_day: PartOfDay::Evening,
        in_progress: Vec::new(),
    };
    Grounds { ctx, ..grounds }
}

fn starting<'a>(sections: &'a [Section], kind: &str) -> &'a Section {
    let found = sections.iter().find(|section| section.id.starts_with(kind));
    found.unwrap_or_else(|| panic!("no {kind} row among {:?}", ids(sections)))
}

fn ids(sections: &[Section]) -> Vec<&str> {
    sections.iter().map(|section| section.id.as_str()).collect()
}

#[test]
fn a_row_that_follows_a_title_carries_the_title_it_follows() {
    let (state, user) = home_of_a_fan();
    let grounds = Grounds::read(&state, &state.db, &user);
    let board = grounds.board(&state, &state.db, "en");

    let sections = page::laid(&board, board.because());

    let because = starting(&sections, "because:");
    let Some(Lead::Title { entry }) = &because.lead else {
        panic!("no title: {:?}", because.lead)
    };
    assert_eq!(because.layout, Layout::Because);
    assert_eq!(because.id, format!("because:{}", entry.id()));
    assert!(!ids_of(because).contains(&entry.id()));
}

#[test]
fn a_row_about_a_director_says_how_many_of_their_films_are_here_and_seen() {
    let (state, user) = home_of_a_fan();
    let grounds = Grounds::read(&state, &state.db, &user);
    let board = grounds.board(&state, &state.db, "en");

    let sections = page::laid(&board, board.people());

    let person = starting(&sections, "person:");
    let Some(Lead::Person(somebody)) = &person.lead else {
        panic!("nobody: {:?}", person.lead)
    };
    let expected = LeadPerson {
        name: "Celine Marchand".into(),
        tmdb_id: Some(7),
        photo: Some("/p.webp".into()),
        directs: true,
        held: 9,
        seen: 3,
    };
    assert_eq!(person.layout, Layout::Person);
    assert_eq!(*somebody, expected);
}

#[test]
fn a_page_never_draws_one_shape_twice_but_a_rail_and_a_shelf() {
    let (state, user) = home_of_a_fan();
    let grounds = on_a_tuesday_evening(Grounds::read(&state, &state.db, &user));

    let sections = page::compose(&grounds.board(&state, &state.db, "en"), &ArrangedHome::default());

    let mut shapes: Vec<Layout> = sections.iter().map(|section| section.layout).collect();
    shapes.retain(|shape| !matches!(shape, Layout::Rail | Layout::Shelf));
    let distinct: std::collections::HashSet<Layout> = shapes.iter().copied().collect();
    assert_eq!(shapes.len(), distinct.len(), "{shapes:?}");
    assert!(shapes.len() > 1, "{shapes:?}");
}

#[test]
fn a_section_keeps_the_shape_it_wore_when_the_home_is_put_together_again_that_day() {
    let (state, user) = home_of_a_fan();
    let whose = (user.as_str(), state.home.clocks.day(&user, now_ms().div_euclid(1000)));
    let morning = build_home(&state, &state.db, "en", &user);
    let recent = row(&morning, "recent").expect("what was just added").clone();
    let worn = state.home.worn.on(whose);
    let other = if recent.layout == Layout::Lines { Layout::Dense } else { Layout::Lines };
    state.home.worn.keep(whose, &[Section { layout: other, ..recent.clone() }]);

    let evening = build_home(&state, &state.db, "en", &user);

    assert_eq!(worn["recent"], recent.layout);
    assert_eq!(row(&evening, "recent").map(|section| section.layout), Some(other));
}

#[test]
fn a_title_picked_for_the_viewer_says_why_it_was() {
    let (state, user) = home_of_a_fan();

    let sections = build_home(&state, &state.db, "en", &user);

    let picked = row(&sections, "for-you").expect("the picks of this viewer");
    assert!(matches!(picked.layout, Layout::Stage | Layout::Mosaic | Layout::Shelf));
    assert!(!picked.notes.is_empty());
}
