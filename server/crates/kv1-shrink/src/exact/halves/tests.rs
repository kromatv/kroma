use super::super::MOST;
use super::put;
use crate::lanes::Eight;

#[test]
fn columns_past_the_end_of_a_square_are_left_out() {
    let mut samples = [3; MOST];

    put::<8>(&[Eight::all(9); 8], &mut samples, MOST / 8);

    assert_eq!(samples, [3; MOST]);
}
