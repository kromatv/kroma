use super::*;

fn mark(len: u32) -> Mark {
    Mark {
        before: 0,
        len,
        heard: vec![Some(u64::from(len) * 10), None],
    }
}

fn marks(lens: &[u32]) -> Marks {
    let mut marks = Marks::new(4, 2);
    lens.iter()
        .enumerate()
        .for_each(|(index, len)| marks.note(index, mark(*len)));
    marks
}

#[test]
fn parts_count_once_all_those_before_them_are_known() {
    let mut marks = marks(&[5]);

    marks.note(2, mark(7));
    assert_eq!((marks.known(), marks.len()), (1, 5));

    marks.note(1, mark(6));
    assert_eq!((marks.known(), marks.len()), (3, 18));
}

#[test]
fn a_byte_is_in_the_part_it_belongs_to() {
    let marks = marks(&[5, 6, 7]);

    let found = [0, 4, 5, 10, 11, 17].map(|at| marks.at(at));

    assert_eq!(found, [(0, 0), (0, 0), (1, 5), (1, 5), (2, 11), (2, 11)]);
}

#[test]
fn a_byte_past_what_is_known_is_in_the_part_after_it() {
    assert_eq!(marks(&[5, 6]).at(400), (2, 11));
}

#[test]
fn what_was_written_down_is_read_back() {
    let marks = marks(&[5, 6, 7]);

    let mut other = Marks::new(4, 2);
    other.read(&marks.written());

    assert!(other.each().eq(marks.each()));
    assert_eq!((other.known(), other.len()), (3, 18));
}

#[test]
fn something_written_down_does_not_change_what_is_known() {
    let mut marks = marks(&[5, 6]);

    let mut other = Marks::new(4, 2);
    [9, 9, 9]
        .iter()
        .enumerate()
        .for_each(|(index, len)| other.note(index, mark(*len)));
    marks.read(&other.written());

    assert_eq!(
        marks.each().map(|mark| mark.len).collect::<Vec<_>>(),
        [5, 6, 9]
    );
}

#[test]
fn a_note_cut_short_gives_the_whole_marks_in_it() {
    let written = marks(&[5, 6]).written();

    let mut other = Marks::new(4, 2);
    other.read(&written[..written.len() - 1]);

    assert_eq!(other.known(), 1);
}

#[test]
fn a_part_the_film_does_not_have_is_not_noted() {
    let mut marks = marks(&[5]);

    marks.note(4, mark(9));

    assert_eq!((marks.known(), marks.len()), (1, 5));
    assert_eq!(marks.each().count(), 1);
}

#[test]
fn what_is_put_before_a_part_counts_with_it() {
    let mut marks = marks(&[5, 6]);
    marks.note(3, mark(8));

    marks.put_before(1, 4);
    marks.put_before(3, 2);

    assert_eq!((marks.known(), marks.len()), (2, 15));
    marks.note(2, mark(7));
    assert_eq!((marks.known(), marks.len()), (4, 32));
}
