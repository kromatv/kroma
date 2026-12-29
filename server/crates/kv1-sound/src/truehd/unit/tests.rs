use super::super::testing::unit;
use super::*;

const FIRST: [(u32, u32); 1] = [(0xABCD, 16)];
const SECOND: [(u32, u32); 2] = [(0x1234, 16), (0x56, 8)];

fn two(is_first: bool) -> Vec<u8> {
    unit(is_first, &[FIRST.to_vec(), SECOND.to_vec()])
}

#[test]
fn a_unit_holds_layers_and_says_what_they_are_part_of() {
    let bytes = two(true);

    let read = Unit::read(&bytes, 0).expect("a unit");

    let sync = Sync {
        rate: 48_000,
        lasting: 40,
        rooms: [0b01111, 0b0100_1111],
        layers: 2,
        size: 28,
    };
    assert_eq!(read.sync, Some(sync));
    assert_eq!(
        read.layers,
        [Some(&[0xAB, 0xCD][..]), Some(&[0x12, 0x34, 0x56, 0])]
    );
}

#[test]
fn a_unit_that_does_not_say_how_many_layers_it_has_is_read_by_what_was_told() {
    let bytes = two(false);

    let read = Unit::read(&bytes, 2).expect("a unit");

    assert_eq!(read.sync, None);
    assert_eq!(
        read.layers,
        [Some(&[0xAB, 0xCD][..]), Some(&[0x12, 0x34, 0x56, 0])]
    );
}

#[test]
fn a_faster_stream_has_as_many_more_samples_in_a_unit() {
    let read = |rate: u8| {
        let mut bytes = two(true);
        bytes[8] = rate << 4;
        let sync = Unit::read(&bytes, 0)?.sync?;
        Some((sync.rate, sync.lasting))
    };

    assert_eq!(read(1), Some((96_000, 80)));
    assert_eq!(read(2), Some((192_000, 160)));
    assert_eq!(read(3), None);
    assert_eq!(read(8), Some((44_100, 40)));
    assert_eq!(read(9), Some((88_200, 80)));
}

#[test]
fn a_stream_may_say_more_of_itself() {
    let mut sync = two(true)[4..32].to_vec();
    sync[25] |= 1;
    sync[26] = 0x20;

    assert_eq!(Sync::read(&sync).map(|sync| sync.size), Some(34));
}

#[test]
fn a_damaged_unit_is_not_read() {
    let layers = |at: usize| {
        let mut bytes = two(true);
        bytes[at] ^= 4;
        Unit::read(&bytes, 0).map(|unit| unit.layers.map(|layer| layer.is_some()))
    };

    assert_eq!(layers(2), None);
    assert_eq!(layers(33), None);
    assert_eq!(layers(36), Some([false, true]));
    assert_eq!(layers(38), Some([false, true]));
    assert_eq!(layers(39), Some([false, true]));
    assert_eq!(layers(40), Some([true, false]));
    assert_eq!(Unit::read(&two(true)[..43], 0), None);
    assert_eq!(Unit::read(&[], 1), None);
}

#[test]
fn a_layer_with_no_check_is_given_as_it_is() {
    const IS_CHECKED: u8 = 0b0010_0000;
    let mut bytes = two(true);
    bytes[0] ^= IS_CHECKED;
    bytes[32] ^= IS_CHECKED;

    let [first, second] = Unit::read(&bytes, 0).expect("a unit").layers;

    assert_eq!(first.map(<[u8]>::len), Some(4));
    assert_eq!(second, Some(&[0x12, 0x34, 0x56, 0][..]));
}
