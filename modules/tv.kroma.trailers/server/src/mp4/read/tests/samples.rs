use super::*;

fn composition_offsets(track: &Track) -> Vec<i32> {
    track.samples.iter().map(|sample| sample.cto).collect()
}

#[test]
fn the_defaults_of_the_fragment_fill_what_the_run_leaves_out() {
    let tfhd = words(b"tfhd", (0, BASE_IS_MOOF | 0x3a), &[1, 1, 7, 9, NON_SYNC]);
    let trun = words(b"trun", (0, 0x01), &[2, 50]);

    let track = read_trafs(&[&traf(&[&tfhd, &trun])]);

    assert_eq!(placed(&track), vec![(50, 9), (59, 9)]);
    assert_eq!(durations(&track), vec![7, 7]);
    assert_eq!(composition_offsets(&track), vec![0, 0]);
    assert_eq!(sync(&track), vec![false, false]);
}

#[test]
fn the_defaults_of_the_movie_fill_what_the_fragment_leaves_out() {
    let defaults = [(3, 40), (4, 30), (5, NON_SYNC)];
    let tfhd = words(b"tfhd", (0, BASE_IS_MOOF), &[1]);
    let trun = words(b"trun", (0, 0x01), &[1, 50]);
    let file = after_init(&[&[&traf(&[&tfhd, &trun])]]);

    let track = read(
        &defaults
            .into_iter()
            .fold(file, |file, word| with_word(file, b"trex", word)),
    )
    .unwrap();

    assert_eq!(placed(&track), vec![(50, 30)]);
    assert_eq!(durations(&track), vec![40]);
    assert_eq!(sync(&track), vec![false]);
}

#[test]
fn the_movie_defaults_of_another_track_are_not_used() {
    let tfhd = words(b"tfhd", (0, BASE_IS_MOOF), &[1]);
    let trun = words(b"trun", (0, 0x01), &[1, 50]);
    let file = after_init(&[&[&traf(&[&tfhd, &trun])]]);
    let file = with_word(with_word(file, b"trex", (1, 9)), b"trex", (4, 30));

    let track = read(&file).unwrap();

    assert_eq!(placed(&track), vec![(50, 0)]);
}

#[test]
fn the_first_sample_of_a_run_can_carry_flags_of_its_own() {
    let tfhd = words(b"tfhd", (0, BASE_IS_MOOF | 0x20), &[1, NON_SYNC]);
    let trun = words(b"trun", (0, 0x205), &[3, 50, 0, 1, 1, 1]);

    let track = read_trafs(&[&traf(&[&tfhd, &trun])]);

    assert_eq!(sync(&track), vec![true, false, false]);
}

#[test]
fn a_sample_reads_its_own_duration_size_flags_and_composition_offset() {
    let tfhd = words(b"tfhd", (0, BASE_IS_MOOF), &[1]);
    let trun = words(
        b"trun",
        (0, 0xf01),
        &[2, 50, 3, 10, 0, 5, 4, 20, NON_SYNC, 6],
    );

    let track = read_trafs(&[&traf(&[&tfhd, &trun])]);

    assert_eq!(placed(&track), vec![(50, 10), (60, 20)]);
    assert_eq!(durations(&track), vec![3, 4]);
    assert_eq!(sync(&track), vec![true, false]);
    assert_eq!(composition_offsets(&track), vec![5, 6]);
}

#[test]
fn a_composition_offset_is_signed_only_in_a_later_version_of_the_run() {
    let tfhd = words(b"tfhd", (0, BASE_IS_MOOF), &[1]);
    let minus_two = (-2i32).cast_unsigned();
    let unsigned = words(b"trun", (0, 0x801), &[1, 50, minus_two]);
    let signed = words(b"trun", (1, 0x801), &[1, 50, minus_two]);

    let track = read_trafs(&[&traf(&[&tfhd, &unsigned, &signed])]);

    assert_eq!(composition_offsets(&track), vec![i32::MAX, -2]);
}

#[test]
fn a_gap_between_two_fragments_stretches_the_sample_before_it() {
    let tfhd = words(b"tfhd", (0, BASE_IS_MOOF | 0x08), &[1, 10]);
    let trun = words(b"trun", (0, 0x201), &[2, 50, 1, 1]);
    let at = |decode: u32| traf(&[&tfhd, &words(b"tfdt", (0, 0), &[decode]), &trun]);

    let track = read_trafs(&[&at(100), &at(125), &at(140)]);

    assert_eq!(track.start, 100);
    assert_eq!(durations(&track), vec![10, 15, 10, 10, 10, 10]);
}

#[test]
fn a_gap_longer_than_a_sample_can_last_is_left_out() {
    let tfhd = words(b"tfhd", (0, BASE_IS_MOOF | 0x08), &[1, 10]);
    let trun = words(b"trun", (0, 0x201), &[1, 50, 1]);
    let at = |decode: [u32; 2]| traf(&[&tfhd, &words(b"tfdt", (1, 0), &decode), &trun]);

    let track = read_trafs(&[&at([0, 0]), &at([1, 10]), &at([1, 25])]);

    assert_eq!(durations(&track), vec![10, 15, 10]);
}

#[test]
fn a_decode_time_of_sixty_four_bits_is_read_whole() {
    let tfhd = words(b"tfhd", (0, BASE_IS_MOOF), &[1]);
    let tfdt = words(b"tfdt", (1, 0), &[1, 2]);
    let trun = words(b"trun", (0, 0x201), &[1, 50, 1]);

    let track = read_trafs(&[&traf(&[&tfhd, &tfdt, &trun])]);

    assert_eq!(track.start, (1 << 32) + 2);
}

#[test]
fn a_run_promising_more_samples_than_a_trailer_holds_is_refused() {
    let tfhd = words(b"tfhd", (0, BASE_IS_MOOF), &[1]);
    let first = words(b"trun", (0, 0x201), &[1, 50, 1]);
    let run = |count: u32| {
        let trun = words(b"trun", (0, 0x01), &[count, 50]);
        after_init(&[&[&traf(&[&tfhd, &first, &trun])]])
    };

    let refusals = [1_999_999, 2_000_000].map(|count| refusal(&run(count)));

    assert_eq!(
        refusals,
        [
            "read 2000000 samples",
            "more samples than this remuxer takes"
        ]
    );
}

#[test]
fn a_gap_after_a_fragment_with_no_sample_stretches_nothing() {
    let tfhd = words(b"tfhd", (0, BASE_IS_MOOF | 0x08), &[1, 10]);
    let at = |decode: u32, trun: &[u8]| traf(&[&tfhd, &words(b"tfdt", (0, 0), &[decode]), trun]);
    let empty = words(b"trun", (0, 0x01), &[0, 50]);
    let one = words(b"trun", (0, 0x201), &[1, 50, 1]);

    let track = read_trafs(&[&at(100, &empty), &at(200, &one)]);

    assert_eq!(track.start, 100);
    assert_eq!(durations(&track), vec![10]);
}

#[test]
fn a_fragment_starting_early_leaves_the_sample_before_it_alone() {
    let tfhd = words(b"tfhd", (0, BASE_IS_MOOF | 0x08), &[1, 10]);
    let trun = words(b"trun", (0, 0x201), &[1, 50, 1]);
    let at = |decode: u32| traf(&[&tfhd, &words(b"tfdt", (0, 0), &[decode]), &trun]);

    let track = read_trafs(&[&at(100), &at(105), &at(125)]);

    assert_eq!(durations(&track), vec![10, 15, 10]);
}
