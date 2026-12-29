use super::super::testing::{begun, stereo};
use super::*;
use crate::bits::testing::written;

fn read(restart: &Restart, damaged: Option<usize>) -> Option<Restart> {
    let mut bytes = written(&begun(restart));
    if let Some(bit) = damaged {
        bytes[bit / 8] ^= 0x80 >> (bit % 8);
    }
    Restart::read(&mut Bits::at(&bytes, 2))
}

fn all_told() -> Restart {
    let mut places = [0; MOST];
    places[..6].copy_from_slice(&[0, 1, 2, 5, 4, 3]);
    Restart {
        coded: 2..=4,
        mixed: 5,
        has_noise_channels: false,
        noise: 9,
        seed: 0x7A_5C31,
        is_checked: true,
        places,
    }
}

#[test]
fn a_restart_says_what_a_layer_holds() {
    assert_eq!(read(&stereo(), None), Some(stereo()));
    assert_eq!(read(&all_told(), None), Some(all_told()));
}

#[test]
fn a_damaged_restart_is_not_read() {
    for bit in 2..135 {
        assert_eq!(read(&stereo(), Some(bit)), None, "{bit}");
    }
}

#[test]
fn channels_there_is_no_room_for_are_refused() {
    let coded = |coded| read(&Restart { coded, ..stereo() }, None);

    assert_eq!(coded(0..=2), None);
    assert_eq!(coded(std::ops::RangeInclusive::new(2, 1)), None);
    assert_eq!(
        read(
            &Restart {
                mixed: 14,
                ..stereo()
            },
            None
        ),
        None
    );
}
