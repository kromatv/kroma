use super::*;
use crate::bits::testing::written;

fn samples<const N: usize>(depth: usize, fields: &[(u32, u32)]) -> Option<[i32; N]> {
    let bytes = written(fields);
    let mut samples = [0; N];
    read(&mut Bits::at(&bytes, 0), depth, &mut samples)?;
    Some(samples)
}

// The head of a channel of this kind, all of whose bits are used.
fn head(kind: u32) -> [(u32, u32); 3] {
    [(0, 1), (kind, 6), (0, 1)]
}

#[test]
fn a_channel_may_be_one_sample_all_along() {
    let read = samples(8, &[&head(0)[..], &[(0xFE, 8)]].concat());

    assert_eq!(read, Some([-2; 5]));
}

#[test]
fn a_channel_may_be_written_as_it_is() {
    let read = samples(8, &[&head(1)[..], &[(0xFF, 8), (3, 8), (0x80, 8)]].concat());

    assert_eq!(read, Some([-1, 3, -128]));
}

#[test]
fn bits_no_sample_uses_are_left_out() {
    let head = [(0, 1), (1, 6), (1, 1), (0, 2), (1, 1)];

    let read = samples(8, &[&head[..], &[(1, 5), (0x1F, 5)]].concat());

    assert_eq!(read, Some([8, -8]));
}

#[test]
fn a_sample_is_foretold_from_those_before_it() {
    const NO_DIFFERENCE: [(u32, u32); 3] = [(0, 2), (0, 4), (15, 4)];
    let read = |order: u32, first: &[(u32, u32)]| {
        samples(
            8,
            &[&head(8 + order)[..], first, &NO_DIFFERENCE, &[(0, 5)]].concat(),
        )
    };

    assert_eq!(read(0, &[]), Some([0; 6]));
    assert_eq!(read(1, &[(4, 8)]), Some([4; 6]));
    assert_eq!(read(2, &[(1, 8), (3, 8)]), Some([1, 3, 5, 7, 9, 11]));
    assert_eq!(
        read(3, &[(0, 8), (1, 8), (4, 8)]),
        Some([0, 1, 4, 9, 16, 25])
    );
    assert_eq!(
        read(4, &[(0, 8), (1, 8), (8, 8), (27, 8)]),
        Some([0, 1, 8, 27, 64, 125])
    );
}

#[test]
fn how_far_a_sample_is_from_what_was_foretold_is_added() {
    let parts = [(0, 2), (1, 4)];
    let first = [(1, 4), (0b10, 2), (0b011, 3)];
    let second = [(15, 4), (3, 5), (0b111, 3), (0b010, 3), (0, 3)];

    let read = samples(
        8,
        &[&head(9)[..], &[(10, 8)], &parts, &first, &second].concat(),
    );

    assert_eq!(read, Some([10, 10, 8, 7, 9, 9]));
}

#[test]
fn a_part_may_have_longer_numbers() {
    let parts = [(1, 2), (0, 4), (17, 5)];
    let rest = [(1, 1), (0x1_FFFE, 17), (1, 2), (1, 17)];

    let read = samples(24, &[&head(8)[..], &parts, &rest].concat());

    assert_eq!(read, Some([0xFFFF, -0x1_0001]));
}

// The order, how many bits each of its numbers has, how far down, and those.
fn foretold(order: u32, [width, shift]: [u32; 2]) -> Option<[i32; 40]> {
    let first: Vec<_> = (1..=order).map(|sample| (sample, 8)).collect();
    let way: Vec<_> = (0..order)
        .map(|at| (u32::from(at == order - 1), width + 1))
        .collect();
    let rest = [(0, 2), (0, 4), (15, 4), (0, 5)];
    let how = [(width, 4), (shift, 5)];
    samples(
        8,
        &[&head(31 + order)[..], &first, &how, &way, &rest].concat(),
    )
}

#[test]
fn a_way_of_its_own_reaches_up_to_32_samples_back() {
    for order in [1, 4, 5, 8, 9, 12, 13, 32] {
        let read = foretold(order, [3, 0]).expect("samples");

        let expected: Vec<i32> = (0..40).map(|at| at % order as i32 + 1).collect();
        assert_eq!(read[..], expected, "{order}");
    }
}

#[test]
fn what_is_foretold_is_brought_down() {
    let read = foretold(1, [3, 1]).expect("samples");

    assert_eq!(read[..3], [1, 0, 0]);
}

#[test]
fn what_no_coder_writes_is_refused() {
    let zeros = [(0, 32); 4];
    let read = |head: &[(u32, u32)]| samples::<8>(8, &[head, &zeros].concat());

    assert_eq!(read(&[(1, 1), (0, 7)]), None);
    assert_eq!(read(&head(2)), None);
    assert_eq!(read(&head(13)), None);
    assert_eq!(read(&[(0, 1), (0, 6), (1, 1), (1, 8)]), None);
    assert_eq!(read(&[&head(8)[..], &[(2, 2)]].concat()), None);
    assert_eq!(read(&[&head(8)[..], &[(0, 2), (4, 4)]].concat()), None);
    assert_eq!(
        read(&[&head(12)[..], &[(0, 32), (0, 2), (2, 4)]].concat()),
        None
    );
    assert_eq!(read(&head(63)), None);
    assert_eq!(foretold(1, [15, 0]), None);
    assert_eq!(foretold(1, [3, 31]), None);
    assert_eq!(samples::<8>(32, &head(0)), None);
}
