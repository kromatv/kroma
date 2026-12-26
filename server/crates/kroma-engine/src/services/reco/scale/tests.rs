use super::*;
use crate::db::TitleFacts;
use crate::services::reco::Catalog;

#[test]
fn a_signal_counts_once_two_titles_differ_by_it() {
    let of = |values: &[f32]| span(values.iter().copied());

    assert_eq!(of(&[0.25, 0.75]), Some((0.25, 0.5)));
    assert_eq!(of(&[0.5]), None);
    assert_eq!(of(&[0.5, 0.5]), None);
    assert_eq!(of(&[0.0, f32::EPSILON]), None);
}

#[test]
fn values_are_stretched_from_the_lowest_to_the_highest_and_an_absent_one_sits_on_average() {
    let of = |values: &[Option<f32>]| stretched(values.iter().copied());

    assert_eq!(
        of(&[Some(2.0), None, Some(4.0), Some(2.0), Some(4.0), Some(3.0)]),
        [0.0, 0.5, 1.0, 0.0, 1.0, 0.5]
    );
    assert_eq!(of(&[Some(2.0), None, Some(2.0)]), [0.0; 3]);
    assert_eq!(of(&[None, None]), [0.0; 2]);
}

#[test]
fn fame_grows_with_the_votes_and_stops_at_thirty_thousand() {
    let of = |votes| {
        let title = TitleFacts {
            votes,
            ..TitleFacts::default()
        };
        fame(&Catalog::build(vec![title]).titles[0])
    };

    assert_eq!(
        (of(None), of(Some(30_000)), of(Some(90_000))),
        (0.0, 1.0, 1.0)
    );
    assert!(of(Some(100)) > 0.4 && of(Some(100)) < 0.5);
}
