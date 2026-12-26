use super::*;

const HOME: [&str; 6] = [
    "trending",
    "because:x",
    "genre:35",
    "person:y",
    "genre:27",
    "acclaimed",
];

fn page(viewer: &str, holds: &str) -> Found {
    let rows = HOME.map(|section| (kind_of(section).to_string(), section == holds));
    Found {
        viewer: viewer.into(),
        rows: rows.into(),
    }
}

fn pages(viewer: &str, holds: &str, times: usize) -> Vec<Found> {
    vec![page(viewer, holds); times]
}

fn laid(order: &RowOrder, viewer: &str) -> Vec<&'static str> {
    order.arrange((viewer, 0), HOME.to_vec(), |section| section)
}

#[test]
fn before_anything_was_finished_the_rows_stand_as_they_were_written() {
    assert_eq!(laid(&RowOrder::learn(&[], 8.0), "ana"), HOME);
}

#[test]
fn the_kind_that_held_what_was_finished_comes_first_and_the_others_keep_their_order() {
    let order = RowOrder::learn(&pages("ana", "acclaimed", 40), 8.0);

    let laid = laid(&order, "ana");

    assert_eq!(laid[0], "acclaimed");
    assert!(
        place(&laid, "trending") < place(&laid, "genre:27"),
        "{laid:?}"
    );
}

fn place(laid: &[&str], section: &str) -> Option<usize> {
    laid.iter().position(|row| *row == section)
}

#[test]
fn a_kind_nothing_is_known_of_is_worth_what_its_place_brings() {
    let order = RowOrder::learn(&pages("ana", "acclaimed", 4), 8.0);

    let [top, middle, low] = [0, 5, 15].map(|slot| order.worth("bob", (slot, "saved")));

    assert_eq!((middle / top, low / top), (0.5, 0.25));
}

#[test]
fn one_page_moves_a_row_less_than_forty_do() {
    let after = |times| {
        let order = RowOrder::learn(&pages("ana", "acclaimed", times), 32.0);
        order.worth("ana", (5, "acclaimed")) / order.worth("ana", (5, "trending"))
    };

    assert!(after(1) < after(40));
}

#[test]
fn each_viewer_s_own_rows_come_first_for_them_unless_all_are_laid_alike() {
    let mut found = pages("ana", "acclaimed", 40);
    found.extend(pages("bob", "because:x", 15));

    let order = RowOrder::learn(&found, 8.0);
    let alike = order.for_all_alike();

    let first = ["ana", "bob", "somebody new"].map(|viewer| laid(&order, viewer)[0]);
    assert_eq!(first, ["acclaimed", "because:x", "acclaimed"]);
    assert_eq!(laid(&alike, "bob")[0], "acclaimed");
}

#[test]
fn two_rows_of_a_kind_are_kept_apart_while_another_is_left() {
    let order = RowOrder::learn(&pages("ana", "genre:35", 40), 8.0);

    let sections = vec!["trending", "genre:1", "genre:2", "genre:3"];
    let laid = order.arrange(("ana", 0), sections, |section| section);

    assert_eq!(laid, ["genre:1", "trending", "genre:2", "genre:3"]);
}

#[test]
fn the_order_sways_with_the_day_and_never_by_much() {
    let order = RowOrder::learn(&pages("ana", "acclaimed", 40), 8.0);

    let days: Vec<Vec<&str>> = (0..30)
        .map(|day| order.arrange(("ana", day), HOME.to_vec(), |section| section))
        .collect();

    assert!(days.iter().any(|laid| laid != &days[0]));
    assert!(days.iter().all(|laid| laid[0] == "acclaimed"), "{days:?}");
}

#[test]
fn an_order_is_read_back_as_it_was_kept() {
    let order = RowOrder::learn(&pages("ana", "acclaimed", 3), 8.0);

    let json = serde_json::to_string(&order).unwrap();

    assert_eq!(serde_json::from_str::<RowOrder>(&json).unwrap(), order);
}
