use super::board::Draft;
use super::fixtures::{finished, plain, plenty, Page, DAY, NOW};
use super::{Browse, BrowseSort};
use crate::db::TitleFacts;
use crate::model::Layout;
use crate::services::reco::catalog::test_support::film;
use crate::services::reco::genre::COMEDY;

fn strips(page: &Page) -> Vec<Draft> {
    page.board().strips(Browse::Movies, BrowseSort::Release)
}

#[test]
fn a_page_sorted_by_rating_opens_on_its_acclaimed_titles() {
    let acclaimed = from(1994, 12).map(|title| TitleFacts {
        rating: Some(9.0),
        ..title
    });

    let rows = Page::of(acclaimed.collect());
    let rows = rows.board().strips(Browse::Movies, BrowseSort::Rating);

    assert_eq!(rows[0].id, "acclaimed");
}

fn from(year: u32, n: usize) -> impl Iterator<Item = TitleFacts> {
    (0..n).map(move |i| TitleFacts {
        year: Some(year),
        ..plain(&format!("{year}-{i}"))
    })
}

fn decades(titles: Vec<TitleFacts>) -> Vec<(String, usize)> {
    strips(&Page::of(titles))
        .into_iter()
        .filter(|draft| draft.id.starts_with("decade:"))
        .map(|draft| (draft.title, draft.ids.len()))
        .collect()
}

fn undated(n: usize) -> impl Iterator<Item = TitleFacts> {
    plenty("m", n).into_iter().map(|title| TitleFacts {
        year: None,
        ..title
    })
}

#[test]
fn a_page_lays_every_row_of_a_kind_that_has_several() {
    let page = Page::of(
        [1984, 1994, 2004]
            .into_iter()
            .flat_map(|year| from(year, 6))
            .collect(),
    );

    let rows = strips(&page);

    assert_eq!(
        rows.iter()
            .filter(|draft| draft.id.starts_with("decade:"))
            .count(),
        3
    );
    assert!(rows.iter().all(|draft| draft.layout == Layout::Wide));
}

#[test]
fn a_decade_gets_a_row_from_six_titles_and_no_more_than_half_of_the_page() {
    let named = |year: u32, n: usize, others: usize| {
        decades(from(year, n).chain(undated(others)).collect())
    };

    assert_eq!(named(1999, 6, 6), [("The 90s".to_string(), 6)]);
    assert_eq!(named(2000, 6, 6), [("The 2000s".to_string(), 6)]);
    assert_eq!(named(1900, 6, 6).len(), 1);
    for (year, n, others) in [(1899, 6, 6), (1999, 5, 9), (1999, 7, 6)] {
        assert!(
            named(year, n, others).is_empty(),
            "{n} films of {year} beside {others}"
        );
    }
}

#[test]
fn what_waited_longest_arrived_more_than_six_months_ago_on_a_known_day() {
    let since = |id: &str, added_at: i64| TitleFacts {
        added_at,
        ..plain(id)
    };
    let page = Page::of(vec![
        since("undated", 0),
        since("first", 1),
        since("old", NOW - 180 * DAY - 1),
        since("six months", NOW - 180 * DAY),
    ]);

    let row = strips(&page)
        .into_iter()
        .find(|draft| draft.id == "unwatched")
        .unwrap();

    let mut held = row.ids;
    held.sort();
    assert_eq!(held, ["first", "old"]);
    assert!(row.reason.is_some());
}

#[test]
fn the_people_a_viewer_comes_back_to_get_a_row_each_and_two_at_most() {
    let of = |director: &str, n: usize| -> Vec<TitleFacts> {
        (0..n)
            .map(|i| film(&format!("{director}{i}"), &[COMEDY], &[], director))
            .collect()
    };
    let titles = [of("Ann", 7), of("Bo", 7), of("Cy", 7)].concat();
    let starring = titles.iter().map(|title| TitleFacts {
        cast: title.directors.clone(),
        directors: Vec::new(),
        ..title.clone()
    });
    let starring: Vec<TitleFacts> = starring.collect();
    let watched = ["Ann0", "Ann1", "Bo0", "Bo1", "Cy0", "Cy1"].map(|id| (id, finished()));

    let people = Page::after(titles, watched.clone()).board().people();
    let actors = Page::after(starring, watched).board().people();

    assert_eq!([people.len(), actors.len()], [2, 2]);
    assert!(people[0].title.starts_with("From") && actors[0].title.starts_with("With"));
    assert!(people
        .iter()
        .all(|draft| draft.min == 4 && draft.ids.len() == 5));
}
