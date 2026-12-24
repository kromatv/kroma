use kroma::serde_json::{json, Value};
use kroma::testing::{FakeUpstream, Received};

use crate::next_date;

fn tvmaze(show: Value) -> FakeUpstream {
    FakeUpstream::new()
        .get("/singlesearch/shows", move |_: &Received| show.clone())
}

#[test]
fn the_date_of_the_next_episode_is_read_from_the_answer() {
    let tvmaze = tvmaze(json!({
        "name": "Caminandes",
        "_embedded": { "nextepisode": { "airdate": "2027-01-08" } },
    }));

    let date = next_date(&tvmaze.url(), "Caminandes").unwrap();

    assert_eq!(date.as_deref(), Some("2027-01-08"));
}

#[test]
fn a_show_that_ended_has_no_date() {
    let tvmaze = tvmaze(json!({ "name": "Caminandes" }));

    let date = next_date(&tvmaze.url(), "Caminandes").unwrap();

    assert_eq!(date, None);
}

#[test]
fn a_show_nobody_knows_has_no_date() {
    let tvmaze = FakeUpstream::new();

    let date = next_date(&tvmaze.url(), "Our holidays").unwrap();

    assert_eq!(date, None);
}
