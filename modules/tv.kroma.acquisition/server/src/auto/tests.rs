use kroma::db;
use kroma_scene::{Target, Verdict};

use super::fill::{fills, titles_of, worth_a_slot};
use super::*;
use crate::points::indexer::Query;
use crate::search::SearchTarget;

mod pass;

fn target(
    kind: &'static str,
    season: Option<u32>,
    episodes: Option<Vec<u32>>,
) -> SearchTarget {
    SearchTarget {
        query: Query::Movie {
            tmdb_id: None,
            imdb_id: None,
            title: "T".into(),
            year: None,
        },
        target: Target::Movie { year: None },
        kind,
        season,
        episodes,
    }
}

fn ids(v: &[&str]) -> HashSet<String> {
    v.iter().map(|s| (*s).to_string()).collect()
}

fn row(id: &str, kind: &str, tmdb_id: u64) -> db::WantedRow {
    db::WantedRow {
        id: id.into(),
        request_id: None,
        kind: kind.into(),
        tmdb_id,
        imdb_id: None,
        title: "T".into(),
        year: None,
        season: None,
        episode: None,
        air_date: None,
        status: "wanted".into(),
        last_search_at: None,
    }
}

#[test]
fn only_a_target_holding_a_due_row_spends_a_slot() {
    let due = ids(&["s05e10"]);
    let backlog = vec!["s01e01".to_string(), "s01e02".to_string()];

    assert!(!worth_a_slot(&backlog, &HashSet::new(), &due));
    assert!(worth_a_slot(&["s05e10".to_string()], &HashSet::new(), &due));
}

#[test]
fn a_pack_already_grabbed_this_pass_does_not_spend_a_second_slot() {
    let due = ids(&["s01e01"]);
    let rows = vec!["s01e01".to_string()];

    assert!(!worth_a_slot(&rows, &ids(&["s01e01"]), &due));
    assert!(!worth_a_slot(&[], &HashSet::new(), &due));
}

#[test]
fn target_labels_name_what_was_searched() {
    assert_eq!(target_label(&target("movie", None, None)), "the movie");
    assert_eq!(target_label(&target("season", Some(3), None)), "S03 pack");
    assert_eq!(
        target_label(&target("episode", Some(3), Some(vec![7]))),
        "S03E07"
    );
}

#[test]
fn due_rows_are_searched_title_by_title_in_the_order_they_came() {
    let due = vec![
        row("a", "episode", 7),
        row("b", "movie", 603),
        row("c", "episode", 7),
    ];

    let titles = titles_of(&due);

    assert_eq!(titles, [(RequestKind::Show, 7), (RequestKind::Movie, 603)]);
}

#[test]
fn a_pass_fills_a_slot_and_upgrades_but_never_takes_a_worse_copy() {
    assert!(fills(Verdict::Fill));
    assert!(fills(Verdict::Upgrade(kroma_scene::Reason::Quality)));
    assert!(!fills(Verdict::NotBetter(kroma_scene::Reason::LowerQuality)));
}
