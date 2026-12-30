use super::{Cut, Moves};

#[test]
fn quarters_that_move_as_foreseen_are_whole_only_where_their_corners_are_taken() {
    let foreseen = Moves::of(Cut::Whole, [0, 0]);
    let told = Moves::of(Cut::Whole, [1, 1]);

    let in_eights =
        [foreseen, told].map(|moves| [true, false].map(|corners| moves.in_eights(corners)));

    assert_eq!(in_eights, [[true, false], [true, true]]);
}
