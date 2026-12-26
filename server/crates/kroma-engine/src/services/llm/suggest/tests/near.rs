use serde_json::json;

use super::super::near::Near;
use super::{seed_movie, test_state};
use crate::state::SharedState;

fn shelf(titles: usize) -> SharedState {
    let state = test_state();
    for n in 0..titles {
        seed_movie(&state, &format!("itm-{n}"));
    }
    state
}

fn near(titles: usize, least: usize) -> Near {
    Near::to(&shelf(titles), "itm-0", least).unwrap()
}

#[test]
fn the_eight_titles_more_like_this_opens_with_are_left_to_it() {
    let state = shelf(40);
    let all = crate::services::recommend::nearest(&state, "itm-0", 40).unwrap();

    let near = Near::to(&state, "itm-0", 15).unwrap();

    assert_eq!(near.len(), 31);
    assert_eq!(near.chosen(&[json!(1)]), [all[8].id.clone()]);
}

#[test]
fn a_small_library_spares_only_what_it_can() {
    assert_eq!(near(24, 15).len(), 15);
    assert_eq!(near(20, 15).len(), 15);
    assert_eq!(near(6, 15).len(), 5);
}

#[test]
fn the_model_reads_sixty_titles_at_most() {
    assert_eq!(near(90, 15).len(), 60);
}

#[test]
fn a_line_names_a_title_by_what_ties_it_to_another() {
    let state = shelf(1);
    state.sql(
        "INSERT INTO items (id,kind,title,year,container,library,added_at,metadata) \
         VALUES ('heat','movie','Heat',1995,'mkv','lib-movies','t','{\"tmdbId\":949,\"tmdbUrl\":\"x\",\
         \"genres\":[\"Crime\",\"Drama\"],\
         \"cast\":[{\"name\":\"Al Pacino\"},{\"name\":\"Robert De Niro\"},{\"name\":\"Val Kilmer\"}],\
         \"crew\":[{\"name\":\"Michael Mann\",\"job\":\"Director\"},{\"name\":\"Another\",\"job\":\"Director\"}]}')",
    );
    seed_movie(&state, "bare");

    let listed = Near::to(&state, "itm-0", 15).unwrap().listed();

    let mut lines: Vec<&str> = listed.lines().map(|line| &line[3..]).collect();
    lines.sort_unstable();
    assert_eq!(
        lines,
        [
            "Heat (1995): film; Crime, Drama; Michael Mann; Al Pacino, Robert De Niro",
            "Title bare: film",
        ]
    );
    assert!(listed.starts_with("1. ") && listed.contains("\n2. "));
}

#[test]
fn a_number_is_read_as_said_or_as_text_and_one_off_the_list_is_left_out() {
    let near = near(6, 15);
    let ids = near.chosen(&[json!(1), json!(5)]);

    let read = near.chosen(&[
        json!(1),
        json!(" 5 "),
        json!(1),
        json!(0),
        json!(6),
        json!(-1),
        json!("itm-2"),
        json!(null),
    ]);

    assert_eq!(ids.len(), 2);
    assert_eq!(read, ids);
}
