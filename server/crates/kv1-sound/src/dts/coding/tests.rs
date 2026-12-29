use super::super::testing::frame;
use super::*;
use crate::bits::testing::written;

// One channel whose numbers are `told`, in the order they come in.
fn one(told: [u32; 6]) -> Option<Coding> {
    let widths = [5, 5, 3, 2, 3, 3];
    let fields: Vec<_> = [(1, 4), (0, 3)]
        .into_iter()
        .chain(told.into_iter().zip(widths))
        .collect();
    Coding::read(&mut Bits::at(&written(&fields), 0), &frame())
}

#[test]
fn a_channel_is_told_by_its_numbers() {
    let coding = one([30, 9, 1, 0, 6, 5]).expect("a coding");
    let [channel] = &coding.channels[..] else {
        panic!("one channel");
    };

    assert_eq!((coding.parts, channel.bands, channel.sampled), (2, 32, 10));
    assert_eq!(channel.source, Some(0));
    assert!(matches!(channel.scales, Scales::Fine));
    assert!(matches!(channel.depths, Numbers::Plain(4)));
    assert!(matches!(channel.samples[11], (Held::Plain, _)));
}

#[test]
fn what_no_stream_may_say_is_refused() {
    const REFUSED: [[u32; 6]; 4] = [
        [31, 0, 0, 0, 0, 0],
        [9, 0, 2, 0, 0, 0],
        [9, 0, 0, 0, 7, 0],
        [9, 0, 0, 0, 0, 7],
    ];

    for told in REFUSED {
        assert!(one(told).is_none(), "{told:?}");
    }
    let six_channels = written(&[(0, 4), (5, 3)]);
    assert!(Coding::read(&mut Bits::at(&six_channels, 0), &frame()).is_none());
}
