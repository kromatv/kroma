use super::*;
use crate::aac::highs::wide::tables;
use crate::aac::testing::Fields;
use crate::bits::testing::written;

type Table = [(u8, u32)];

// The codes of some changes.
fn changes(table: &Table, changes: &[i32]) -> Fields {
    let none = table.len() as i32 / 2;
    let each = changes.iter().map(|change| table[(none + change) as usize]);
    each.map(|(width, code)| (code, width.into())).collect()
}

fn first(steps: &[i32], count: usize) -> Vec<i32> {
    let none = std::iter::repeat(&0);
    steps.iter().chain(none).take(count).copied().collect()
}

// A part told by band, or in time, where all but the first few bands go on as they are.
fn by_band(table: &Table, steps: &[i32], count: usize) -> Fields {
    [vec![(0, 1)], changes(table, &first(steps, count))].concat()
}

fn in_time(table: &Table, steps: &[i32], count: usize) -> Fields {
    [vec![(1, 1)], changes(table, &first(steps, count))].concat()
}

fn louder(mode: u32) -> Scale {
    let mut scale = Scale::of([&COARSE, &FINE]);
    scale
        .change(&mut Bits::at(&written(&[(1, 1), (mode, 3)]), 0))
        .expect("a way");
    scale
}

fn read(scale: &mut Scale, parts: &[Fields]) -> Option<Vec<[f32; WIDTHS]>> {
    let told = written(&parts.concat());
    scale.read(&mut Bits::at(&told, 0), parts.len())
}

fn ends(fields: &[(u32, u32)]) -> Option<Vec<usize>> {
    let parts = Width::default().read(&mut Bits::at(&written(fields), 0))?;
    Some(parts.iter().map(|part| part.until).collect())
}

#[test]
fn parts_are_as_long_as_each_other_or_end_where_it_is_told() {
    const SAME: (u32, u32) = (0, 1);

    let even = [0, 1, 2, 3].map(|count| ends(&[SAME, (0, 1), (count, 2)]));
    let told = ends(&[SAME, (1, 1), (2, 2), (3, 5), (3, 5), (20, 5)]);
    let whole = ends(&[SAME, (1, 1), (0, 2), (31, 5)]);
    let backwards = ends(&[SAME, (1, 1), (1, 2), (9, 5), (8, 5)]);

    assert_eq!(
        even.map(|ends| ends.expect("parts")),
        [vec![32], vec![32], vec![16, 32], vec![8, 16, 24, 32]]
    );
    assert_eq!(told, Some(vec![4, 4, 21, 32]));
    assert_eq!(whole, Some(vec![32]));
    assert_eq!(backwards, None);
}

#[test]
fn no_band_is_looked_for_until_it_is_told_how_many_there_are() {
    let frame = written(&[(0, 1), (0, 1), (1, 2), (0xffff, 16)]);
    let mut bits = Bits::at(&frame, 0);

    let parts = Width::default().read(&mut bits).expect("a part");

    assert_eq!(bits.passed(), 4);
    assert_eq!(parts.len(), 1);
}

#[test]
fn a_band_goes_on_from_the_one_under_it_or_from_what_it_was() {
    let mut scale = louder(1);

    let told = read(
        &mut scale,
        &[
            by_band(&tables::LEVELS, &[3, -5, 1], 20),
            in_time(&tables::LEVELS_BY_TIME, &[1, 0, -2], 20),
        ],
    );

    let [by_band, in_time] = told.expect("levels")[..] else {
        panic!("not two parts");
    };
    assert_eq!(by_band[..4], [7.0, -4.0, -2.0, -2.0]);
    assert_eq!(in_time[..4], [10.0, -4.0, -7.0, -2.0]);
    assert!(
        by_band[4..]
            .iter()
            .chain(&in_time[4..])
            .all(|by| *by == -2.0)
    );
}

#[test]
fn ten_bands_are_twice_as_wide() {
    let mut scale = louder(3);

    let told = read(&mut scale, &[by_band(&tables::FINE, &[15, -1, -29], 10)]);

    let [told] = told.expect("levels")[..] else {
        panic!("not one part");
    };
    assert_eq!(told[..6], [50.0, 50.0, 45.0, 45.0, -50.0, -50.0]);
}

#[test]
fn thirty_four_bands_are_heard_as_twenty() {
    let mut scale = louder(5);
    let steps: Vec<i32> = (-15..19).map(|step| step.min(15)).collect();
    let changes: Vec<i32> = [-15].into_iter().chain([1; 30]).collect();

    let told = read(&mut scale, &[by_band(&tables::FINE, &changes, 34)]);

    let expected = [
        -14, -13, -11, -10, -8, -6, -5, -4, -2, 0, 1, 2, 3, 4, 5, 7, 9, 11, 14, 15,
    ];
    assert_eq!(scale.last, steps);
    assert_eq!(told, Some(vec![expected.map(|step| FINE.worth(step))]));
}

#[test]
fn nothing_is_known_before_some_is_told_by_itself() {
    let change = in_time(&tables::LEVELS_BY_TIME, &[2], 20);
    let mut scale = louder(1);

    let unknown = read(&mut scale, std::slice::from_ref(&change));
    scale.change(&mut Bits::at(&[0], 0)).expect("none told");
    let none = read(&mut scale, &[Vec::new()]);
    scale
        .change(&mut Bits::at(&written(&[(1, 1), (1, 3)]), 0))
        .expect("a way");
    let known = read(&mut scale, &[change]);

    assert_eq!(unknown, Some(vec![[0.0; WIDTHS]]));
    assert_eq!(none, Some(vec![[0.0; WIDTHS]]));
    assert_eq!(known.expect("levels")[0][..2], [4.0, 0.0]);
}

#[test]
fn steps_and_ways_that_there_are_not_are_damage() {
    let mut scale = louder(1);
    let many = by_band(&tables::LEVELS, &[7, 1], 20);
    let few = by_band(&tables::UNLIKE, &[-1], 20);
    let mut alike = Scale::of([&UNLIKE; 2]);
    alike
        .change(&mut Bits::at(&written(&[(1, 1), (4, 3)]), 0))
        .expect("a way");

    let read = [read(&mut scale, &[many]), read(&mut alike, &[few])];

    assert_eq!(read, [None, None]);
    let way = |way| scale.change(&mut Bits::at(&written(&[(1, 1), (way, 3)]), 0));
    assert_eq!([5, 6, 7].map(way), [Some(()), None, None]);
}

#[test]
fn a_new_way_goes_on_as_loud_as_it_can_be_told() {
    let mut width = Width::default();
    let fine = [
        vec![(1, 1), (1, 1), (4, 3), (0, 1), (0, 1), (0, 1), (1, 2)],
        by_band(&tables::FINE, &[12], 20),
    ];
    let coarse = [(1, 1), (1, 1), (1, 3), (0, 1), (0, 1), (0, 1), (0, 2)];

    let read = [fine.concat(), coarse.to_vec()]
        .map(|fields| width.read(&mut Bits::at(&written(&fields), 0)));

    let turns = read.map(|parts| parts.expect("parts")[0].turns);
    let expected = [35.0, 25.0].map(|louder| [turn((louder, 1.0), Way::Even); WIDTHS]);
    assert_eq!(turns, expected);
}

#[test]
fn what_a_decoder_may_leave_out_is_passed() {
    const HEAD: [(u32, u32); 6] = [(1, 1), (0, 1), (0, 1), (1, 1), (0, 1), (0, 2)];
    let after = |more: &[(u32, u32)]| {
        let fields = [&HEAD[..], more].concat();
        let told = written(&fields);
        let mut bits = Bits::at(&told, 0);
        Width::default().read(&mut bits).expect("parts");
        bits.passed()
    };

    let passed = [after(&[(3, 4)]), after(&[(15, 4), (2, 8)])];

    assert_eq!(passed, [7 + 4 + 24, 7 + 4 + 8 + 17 * 8]);
}
