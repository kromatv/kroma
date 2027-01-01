//! Files that are not what they should be: read to their end, never a panic.

mod support;

use kv1_sound::{Converter, Form, Frames};
use support::{Track, tracks};

// The same numbers on every run, so a failure is one that can be met again.
struct Chance(u64);

impl Chance {
    fn below(&mut self, count: usize) -> usize {
        self.0 ^= self.0 << 13;
        self.0 ^= self.0 >> 7;
        self.0 ^= self.0 << 17;
        (self.0 % count.max(1) as u64) as usize
    }
}

const FORMS: [Form; 3] = [Form::Stereo, Form::Cinema, Form::Room];

// All of `blocks` made into `form`, to the last frame.
fn converted(track: &Track, form: Form, blocks: &[Vec<u8>]) -> Frames {
    let mut converter = Converter::new(&track.stream, form, (0, 0));
    let mut frames = converter.convert(blocks.iter().map(Vec::as_slice));
    let end = converter.finish();
    frames.sizes.extend(end.sizes);
    frames.bytes.extend(end.bytes);
    frames
}

fn is_whole(frames: &Frames) -> bool {
    frames.sizes.iter().sum::<u32>() as usize == frames.bytes.len()
}

fn longest(track: &Track, form: Form) -> usize {
    let samples = track.blocks.len() * track.stream.lasting().max(4096) as usize;
    samples / form.step() as usize + 3
}

#[test]
fn a_bit_that_flips_in_every_block_stops_nothing() {
    const TIMES: u64 = 40;

    for track in tracks() {
        for time in 1..=TIMES {
            let mut chance = Chance(time * 0x9E37_79B9);
            let mut blocks = track.blocks.clone();
            for block in &mut blocks {
                let at = chance.below(block.len());
                block[at] ^= 1 << chance.below(8);
            }

            for form in FORMS {
                let frames = converted(&track, form, &blocks);

                let told = format!("{} {form:?} {time}", track.name);
                assert!(is_whole(&frames), "{told}");
                assert!(frames.sizes.len() <= longest(&track, form), "{told}");
            }
        }
    }
}

#[test]
fn a_block_cut_anywhere_stops_nothing() {
    for track in tracks() {
        let mut chance = Chance(0x2545_F491);
        let mut blocks = track.blocks.clone();
        for block in &mut blocks {
            block.truncate(chance.below(block.len()));
        }

        for form in FORMS {
            let frames = converted(&track, form, &blocks);

            assert!(is_whole(&frames), "{} {form:?}", track.name);
        }
    }
}

#[test]
fn bytes_that_are_no_sound_at_all_stop_nothing() {
    for track in tracks() {
        let mut chance = Chance(0xDEAD_BEEF);
        let mut noise = |block: &Vec<u8>| block.iter().map(|_| chance.below(256) as u8).collect();
        let blocks: Vec<Vec<u8>> = track.blocks.iter().map(&mut noise).collect();

        for form in FORMS {
            let frames = converted(&track, form, &blocks);

            assert!(is_whole(&frames), "{} {form:?}", track.name);
        }
    }
}

#[test]
fn a_track_goes_on_after_blocks_that_were_lost() {
    for track in tracks() {
        let mut blocks = track.blocks.clone();
        let half = blocks.len() / 2;
        blocks[half - 1].fill(0);

        for form in FORMS {
            let whole = converted(&track, form, &track.blocks);
            let frames = converted(&track, form, &blocks);

            let lost = whole.sizes.len() - frames.sizes.len();
            assert!(lost <= 2, "{} {form:?} lost {lost} frames", track.name);
        }
    }
}
