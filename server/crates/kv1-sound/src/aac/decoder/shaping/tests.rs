use super::*;
use crate::aac::decoder::ruler::Ruler;
use crate::bits::testing::written;

fn short_or_long(told: &[(u32, u32)]) -> Shape {
    let told = written(told);
    Shape::read(&mut Bits::at(&told, 0), Ruler::of(48_000, false)).expect("a shape")
}

fn long(bands: u32) -> Shape {
    short_or_long(&[(0, 1), (0, 2), (0, 1), (bands, 6), (0, 1)])
}

fn read(fields: &[(u32, u32)], shape: &Shape) -> Option<Vec<Filter>> {
    filters(&mut Bits::at(&written(fields), 0), shape)
}

#[test]
fn a_filter_goes_over_so_many_bands_from_the_highest_down() {
    let one = |length| [(length, 6), (1, 5), (0, 1), (0, 1), (1, 3)];
    let fields = [&[(2, 2), (0, 1)][..], &one(29), &one(10)].concat();

    let filters = read(&fields, &long(30)).expect("filters");

    let lines: Vec<_> = filters.into_iter().map(|filter| filter.lines).collect();
    assert_eq!(lines, [132..352, 40..132]);
}

#[test]
fn each_line_is_told_by_those_before_it_or_after_it() {
    let half = (FRAC_PI_2 / 3.5).sin();
    let run = |is_downward: u32| {
        let fields = [
            (1, 2),
            (0, 1),
            (49, 6),
            (1, 5),
            (is_downward, 1),
            (0, 1),
            (1, 3),
        ];
        let filters = read(&fields, &long(1)).expect("filters");
        let mut lines = [0.0, 1.0, 0.0, 0.0, 9.0];
        filters.iter().for_each(|filter| filter.run(&mut lines));
        lines
    };

    let [upward, downward] = [run(0), run(1)];

    assert_eq!(upward, [0.0, 1.0, -half, half * half, 9.0]);
    assert_eq!(downward, [-half, 1.0, 0.0, 0.0, 9.0]);
}

#[test]
fn two_reflections_make_the_weights_of_two_lines() {
    let weights = weights([0.5, 0.25].into_iter());

    assert_eq!(weights, [0.625, 0.25]);
}

#[test]
fn what_is_reflected_is_told_in_steps_finer_or_not_and_under_zero_too() {
    let sine = |of: f32| (of * FRAC_PI_2).sin();

    assert_eq!(
        [reflected(3, 0), reflected(-4, 0)],
        [sine(3.0 / 3.5), sine(-4.0 / 4.5)]
    );
    assert_eq!(
        [reflected(7, 1), reflected(-8, 1)],
        [sine(7.0 / 7.5), sine(-8.0 / 8.5)]
    );
}

#[test]
fn a_filter_longer_than_there_are_is_damage_and_one_of_no_length_is_none() {
    let of_order = |order| read(&[(1, 2), (0, 1), (4, 6), (order, 5), (0, 32)], &long(10));

    assert!(of_order(21).is_none());
    assert_eq!(of_order(20).map(|filters| filters.len()), Some(1));
    assert_eq!(of_order(0).map(|filters| filters.len()), Some(0));
}

#[test]
fn each_short_block_has_a_filter_of_its_own() {
    let shape = short_or_long(&[(0, 1), (2, 2), (0, 1), (14, 4), (0, 7)]);
    let none = (0, 1);
    let one = [(1, 1), (1, 1), (4, 4), (1, 3), (0, 1), (1, 1), (0b111, 3)];
    let fields = [&[none; 3][..], &one, &[none; 4]].concat();

    let filters = read(&fields, &shape).expect("filters");

    let [filter] = &filters[..] else {
        panic!("one filter, not {}", filters.len());
    };
    assert_eq!(filter.lines, 3 * 128 + 68..4 * 128);
    assert_eq!(filter.weights, [reflected(-1, 1)]);
}
