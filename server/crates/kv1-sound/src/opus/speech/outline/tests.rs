use super::super::book::{HIGH, LOW};
use super::*;

fn are_apart(lines: &[i32], apart: &[i32]) -> bool {
    let ends = [&[0], lines, &[ALL]].concat();
    ends.windows(2)
        .zip(apart)
        .all(|(two, least)| two[1] - two[0] >= *least)
}

#[test]
fn an_outline_without_changes_is_the_one_of_the_book() {
    let lines = read(&LOW, 0, &[0; 16]);

    let base = LOW.outlines[0].iter().map(|line| i32::from(*line) << 7);
    assert!(lines.iter().zip(base).all(|(line, base)| *line == base));
    assert_eq!(lines[10..], [0; 6]);
}

#[test]
fn a_change_moves_its_line_and_a_part_of_it_those_below() {
    let mut changes = [0; 16];
    changes[9] = 3;

    let [usual, moved] = [[0; 16], changes].map(|changes| read(&LOW, 0, &changes));

    assert!(moved[9] > usual[9]);
    assert!((0..9).any(|at| moved[at] != usual[at]));
    assert!(moved[9] - usual[9] > moved[8] - usual[8]);
}

#[test]
fn lines_are_kept_apart_whatever_the_changes_are() {
    for (book, count) in [(&LOW, 10), (&HIGH, 16)] {
        for which in 0..32 {
            for change in [-10, 10] {
                let mut changes = [change; 16];
                changes
                    .iter_mut()
                    .step_by(3)
                    .for_each(|change| *change = -*change);

                let lines = read(book, which, &changes);

                assert!(are_apart(&lines[..count], book.apart), "{which} {change}");
            }
        }
    }
}

#[test]
fn lines_that_no_try_keeps_apart_are_put_apart_one_by_one() {
    let mut lines = [9000, 100, 32_000, 32_100, 50, 60, 70, 80, 90, 31_000];

    put_apart(&mut lines, LOW.apart);

    assert!(are_apart(&lines, LOW.apart), "{lines:?}");
}

#[test]
fn an_outline_between_two_is_as_far_as_it_is_said_to_be() {
    let to = [400; 16];

    assert_eq!(between(&[0; 16], &to, 1), [100; 16]);
    assert_eq!(between(&to, &[0; 16], 3), [100; 16]);
}
