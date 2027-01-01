use super::*;
use crate::aac::highs::tables::{LOUD, LOUD_BY_TIME, NOISE_BY_TIME};
use crate::aac::highs::testing::{By, HEAD, frame};
use crate::aac::testing::Fields;
use crate::bits::testing::written;

fn read(last: &mut Last, count: usize, fields: &Fields) -> Option<Vec<Told>> {
    let head = Head::read(&mut Bits::at(&written(&HEAD), 0));
    let bands = Bands::of(&head, 48_000).expect("bands");
    let told = written(fields);
    super::read(&mut Bits::at(&told, 0), (&head, &bands), (count, last))
}

fn most(codes: &[(u8, u32)]) -> (u32, u32) {
    let (width, code) = codes[codes.len() - 1];
    (code, width.into())
}

// What `frame` tells by how the first level of each kind changes, in these codes.
fn changed(loud: (u32, u32), noise: (u32, u32)) -> Fields {
    let mut fields = frame(&By::Time);
    let noise_at = fields.len() - 3;
    fields[noise_at] = noise;
    fields[noise_at - 1] = (0, 2 * 4);
    fields.insert(noise_at - 1, loud);
    fields
}

#[test]
fn levels_go_on_from_those_of_the_frame_before() {
    const ONE_MORE: (u32, u32) = (4, 3);
    const ONE_MORE_NOISE: (u32, u32) = (2, 2);
    let mut last = Last::default();
    let first = read(&mut last, 1, &frame(&By::Band)).expect("levels");

    let next = read(&mut last, 1, &changed(ONE_MORE, ONE_MORE_NOISE)).expect("levels");

    let steps = |more: f32| (30.0 * 0.5 + 6.0 + more).exp2();
    assert_eq!(first[0].loud, [[steps(0.0); 5]]);
    assert_eq!(first[0].noise, [[(6.0f32 - 10.0).exp2()]]);
    let [lowest, others @ ..] = &next[0].loud[0][..] else {
        panic!("no levels");
    };
    assert!((lowest / steps(0.5) - 1.0).abs() < 1e-6);
    assert_eq!(others, [steps(0.0); 4]);
    assert_eq!(next[0].noise, [[(6.0f32 - 11.0).exp2()]]);
}

#[test]
fn levels_no_coder_would_tell_are_damage() {
    const SAME: (u32, u32) = (0, 2);
    const SAME_NOISE: (u32, u32) = (0, 1);
    let louder = changed(most(&LOUD_BY_TIME), SAME_NOISE);
    let noisier = changed(SAME, most(&NOISE_BY_TIME));
    let times = |fields: &Fields| {
        let mut last = Last::default();
        read(&mut last, 1, &frame(&By::Band)).expect("levels");
        (1..).find(|_| read(&mut last, 1, fields).is_none())
    };

    assert_eq!(times(&louder), Some(2));
    assert_eq!(times(&noisier), Some(4));
}

#[test]
fn one_damaged_channel_of_two_is_damage_told_together_or_apart() {
    const EVEN: [(u32, u32); 3] = [(0, 2), (0, 2), (0, 1)];
    const CALM: (u32, u32) = (0, 2);
    const BY_BAND: (u32, u32) = (0, 2);
    const LEVEL: [(u32, u32); 2] = [(100, 7), (0, 2 * 4)];
    const NOTHING_MORE: (u32, u32) = (0, 3);
    let damaged = [LEVEL[0], most(&LOUD), (0, 2 * 3)];
    let noise = (0, 5);
    let apart = |levels: &[&[(u32, u32)]]| {
        let begins = [
            &[(0, 1), (0, 1)],
            &EVEN[..],
            &EVEN,
            &[BY_BAND, BY_BAND, CALM, CALM],
        ];
        let ends = [noise, noise, NOTHING_MORE];
        let fields = [&begins.concat()[..], &levels.concat(), &ends].concat();
        read(&mut Last::default(), 2, &fields)
    };
    let together = |levels: &[(u32, u32)]| {
        let begins = [&[(0, 1), (1, 1)], &EVEN[..], &[BY_BAND, BY_BAND, CALM]].concat();
        let side = [(12, 6), (0, 4), (6, 5), NOTHING_MORE];
        let fields = [&begins[..], levels, &[noise], &side].concat();
        read(&mut Last::default(), 2, &fields)
    };

    assert_eq!(apart(&[&LEVEL, &LEVEL]).map(|told| told.len()), Some(2));
    assert!(apart(&[&LEVEL, &damaged]).is_none());
    let even = together(&LEVEL).expect("levels");
    assert_eq!(even[0].loud, even[1].loud);
    assert!(together(&damaged).is_none());
}

#[test]
fn parts_that_cannot_be_are_damage() {
    const EIGHT_PARTS: [(u32, u32); 3] = [(0, 1), (0, 2), (3, 2)];
    let fields = [&EIGHT_PARTS[..], &[(0, 32); 4]].concat();

    assert!(read(&mut Last::default(), 1, &fields).is_none());
}
