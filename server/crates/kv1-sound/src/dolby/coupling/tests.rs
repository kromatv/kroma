use super::super::testing::frame;
use super::*;

const NOISY: [bool; COUNT] = [true; COUNT];
// Lines 73 to 109, in a band of two steps and one of one.
const SPAN: [(u32, u32); 4] = [(3, 4), (3, 4), (1, 1), (0, 1)];
// Lines 133 to 169 of an enhanced frame, whose bands are not told.
const USUAL_BANDS: [(u32, u32); 5] = [(0, 1), (0, 1), (8, 4), (8, 4), (0, 1)];

fn plain(layout: u32) -> Frame {
    Frame {
        layout,
        ..Frame::default()
    }
}

fn enhanced(layout: u32) -> Frame {
    Frame {
        is_enhanced: true,
        ..plain(layout)
    }
}

struct Reader {
    coupling: Coupling,
    frame: Frame,
}

impl Reader {
    fn new(frame: Frame) -> Self {
        Self {
            coupling: Coupling::default(),
            frame,
        }
    }

    fn change(&mut self, fields: &[(u32, u32)]) -> Option<Range<usize>> {
        let bytes = frame(fields, 32);
        let bits = &mut Bits::at(&bytes, 0);
        self.coupling
            .change(bits, (&self.frame, true), &Extension::default())
    }

    fn read(&mut self, fields: &[(u32, u32)]) -> usize {
        let bytes = frame(fields, 32);
        let mut bits = Bits::at(&bytes, 0);
        self.coupling.read(&mut bits, &self.frame);
        bits.passed()
    }

    // The lines of the first two channels where all the shared ones are 1.
    fn give(&self, noisy: [bool; COUNT]) -> [[f32; 256]; 2] {
        let mut channels: [Channel; COUNT] = Default::default();
        channels
            .iter_mut()
            .for_each(|channel| channel.lines.fill(1.0));
        channels[SHARED].span = 73..109;
        channels[SHARED].allocation.depths[73..100].fill(1);
        self.coupling.give(&mut channels, &self.frame, &noisy);
        [channels[1].lines, channels[2].lines]
    }
}

// Both bands of a channel: so many times two halvings and so many sixteenths.
fn loudness(all: u32, first: (u32, u32), second: (u32, u32)) -> [(u32, u32); 5] {
    [
        (all, 2),
        (first.0, 4),
        (first.1, 4),
        (second.0, 4),
        (second.1, 4),
    ]
}

#[test]
fn shared_lines_are_given_to_the_channels_that_have_a_share() {
    let mut reader = Reader::new(plain(3));
    let shares = [(1, 1), (0, 1), (1, 1)];

    assert_eq!(reader.change(&[&shares[..], &SPAN].concat()), Some(73..109));
    let told = loudness(1, (2, 8), (15, 8));
    assert_eq!(
        reader.read(&[&[(1, 1)][..], &told, &[(0, 1)]].concat()),
        1 + 18 + 1
    );

    assert_eq!(
        reader.coupling.shares,
        [false, true, false, true, false, false, false]
    );
    let [one, other] = reader.give(NOISY);
    assert!(one[73..97].iter().all(|line| *line == 6.0 / 32.0));
    assert!(one[97..109].iter().all(|line| *line == 4.0 / 262_144.0));
    assert!(
        one[..73].iter().all(|line| *line == 1.0) && one[109..].iter().all(|line| *line == 0.0)
    );
    assert_eq!(other, [1.0; 256]);
}

#[test]
fn the_right_channel_may_be_the_left_one_turned_around() {
    let mut reader = Reader::new(plain(2));
    let has_sides = (1, 1);
    reader.change(&[&[(1, 1), (1, 1), has_sides][..], &SPAN].concat());

    let one = loudness(0, (2, 0), (2, 0));
    let read = reader.read(&[&[(1, 1)][..], &one, &[(1, 1)], &one, &[(0, 1), (1, 1)]].concat());

    let [left, right] = reader.give(NOISY);
    assert_eq!(read, 2 * 19 + 2);
    assert!(left[73..109].iter().all(|line| *line == 1.0));
    assert!(right[73..97].iter().all(|line| *line == 1.0));
    assert!(right[97..109].iter().all(|line| *line == -1.0));
}

#[test]
fn a_channel_without_noise_has_none_where_nothing_was_coded() {
    let mut reader = Reader::new(plain(2));
    reader.change(&[&[(1, 1), (1, 1), (0, 1)][..], &SPAN].concat());
    let one = loudness(0, (2, 0), (2, 0));
    reader.read(&[&[(1, 1)][..], &one, &[(1, 1)], &one].concat());

    let [left, right] = reader.give(std::array::from_fn(|channel| channel == 1));

    assert_eq!((left[99], left[100]), (1.0, 1.0));
    assert_eq!((right[99], right[100]), (1.0, 0.0));
}

#[test]
fn an_enhanced_frame_tells_every_share_at_first() {
    let mut reader = Reader::new(enhanced(2));
    reader.coupling.begin(&reader.frame);
    assert_eq!(reader.change(&USUAL_BANDS), Some(133..169));

    assert_eq!(reader.coupling.bands.sizes(), [12, 24]);
    let one = loudness(0, (2, 0), (2, 0));
    assert_eq!(reader.read(&[&one[..], &one].concat()), 36);
    assert_eq!(reader.read(&[(0, 1), (0, 1)]), 2);
}

#[test]
fn a_new_enhanced_frame_shares_nothing_until_told() {
    let mut reader = Reader::new(enhanced(2));
    reader.change(&USUAL_BANDS);

    reader.coupling.begin(&reader.frame);

    assert!(!reader.coupling.is_on && !reader.coupling.shares.contains(&true));
    assert_eq!(reader.read(&[]), 0);
}

#[test]
fn a_plain_frame_goes_on_with_the_shares_of_the_one_before() {
    let mut reader = Reader::new(plain(2));
    reader.change(&[&[(1, 1), (1, 1), (0, 1)][..], &SPAN].concat());

    reader.coupling.begin(&reader.frame);
    assert!(reader.coupling.is_on);

    reader.coupling.stop();
    assert!(!reader.coupling.is_on && !reader.coupling.shares.contains(&true));
}

#[test]
fn a_span_without_lines_and_an_unknown_kind_cannot_be_read() {
    let no_lines = [(1, 1), (1, 1), (0, 1), (4, 4), (1, 4)];
    let unknown = [(1, 1), (0, 1), (8, 4), (1, 4)];

    assert_eq!(Reader::new(plain(2)).change(&no_lines), None);
    assert_eq!(Reader::new(enhanced(2)).change(&unknown), None);
}
