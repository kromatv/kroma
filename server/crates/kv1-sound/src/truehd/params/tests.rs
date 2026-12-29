use super::super::testing::stereo;
use super::*;
use crate::bits::testing::written;

fn changed(params: &mut Params, fields: &[(u32, u32)]) -> Option<usize> {
    let bytes = written(fields);
    let mut bits = Bits::at(&bytes, 0);
    params.change(&mut bits, &stereo())?;
    Some(bits.passed())
}

#[test]
fn a_block_may_change_nothing() {
    let mut params = Params::new();

    assert_eq!(changed(&mut params, &[(0, 7)]), Some(7));
    assert_eq!(params, Params::new());
}

#[test]
fn a_block_says_what_is_coded_another_way_from_there_on() {
    const MATRIX: [(u32, u32); 7] = [(1, 4), (0, 4), (1, 1), (1, 1), (1, 2), (0, 2), (0, 1)];
    let mut params = Params::new();

    let fields = [&[(0, 1), (1, 1), (40, 9), (1, 1), (1, 4)][..], &MATRIX].concat();
    let rest = [(1, 1), (2, 4), (3, 4), (1, 1), (5, 4), (6, 4)];
    let codings = [(1, 1), (0, 3), (1, 2), (9, 5), (0, 1)];
    let passed = changed(&mut params, &[&fields[..], &rest, &codings].concat());

    assert_eq!(passed, Some(61));
    assert_eq!(params.lasting, 40);
    assert_eq!(params.matrices.len(), 1);
    assert_eq!(
        (params.up[..3].to_vec(), params.unused[..3].to_vec()),
        (vec![2, 3, 0], vec![5, 6, 0])
    );
    assert_ne!(params.codings[0], Coding::PLAIN);
    assert_eq!(params.codings[1], Coding::PLAIN);
}

#[test]
fn what_is_said_not_to_change_is_not_told_any_more() {
    let mut params = Params::new();

    assert_eq!(
        changed(
            &mut params,
            &[(1, 1), (0b1000_0000, 8), (1, 1), (16, 9), (0, 2)]
        ),
        Some(21)
    );
    assert_eq!(params.lasting, 16);
    assert_eq!(changed(&mut params, &[(0, 1), (0, 2)]), Some(3));
}

#[test]
fn what_no_coder_writes_is_refused() {
    let read = |fields: &[(u32, u32)]| changed(&mut Params::new(), fields);

    assert_eq!(read(&[(0b01, 2), (7, 9)]), None);
    assert_eq!(read(&[(0b01, 2), (161, 9)]), None);
    assert_eq!(read(&[(0b001, 3), (1, 4), (2, 4), (0, 32)]), None);
    assert_eq!(read(&[(0b0001, 4), (8, 4), (0, 32)]), None);
    assert_eq!(read(&[(0b00000, 5), (1, 1), (1, 1), (9, 4), (0, 32)]), None);
}
