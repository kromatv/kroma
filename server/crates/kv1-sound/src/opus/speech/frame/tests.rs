use super::*;

#[test]
fn a_frame_is_told_beside_the_one_before_it_where_that_was_heard() {
    assert_eq!(Beside::of(0, false), Beside::Nothing);
    assert_eq!(Beside::of(0, true), Beside::Nothing);
    assert_eq!(Beside::of(1, true), Beside::Last);
    assert_eq!(Beside::of(1, false), Beside::NothingHeard);
}
