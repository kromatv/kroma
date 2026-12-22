use super::*;

#[test]
fn a_fragment_without_a_track_header_is_refused() {
    let bytes = without(video_fragments().bytes, b"tfhd");

    let refused = refusal(&bytes);

    assert_eq!(refused, "no tfhd box");
}

#[test]
fn a_run_with_no_offset_starts_where_the_run_before_it_ended() {
    let tfhd = words(b"tfhd", (0, BASE_IS_MOOF), &[1]);
    let first = words(b"trun", (0, 0x201), &[2, 100, 10, 20]);
    let second = words(b"trun", (0, 0x200), &[1, 5]);

    let track = read_trafs(&[&traf(&[&tfhd, &first, &second])]);

    assert_eq!(placed(&track), vec![(100, 10), (110, 20), (130, 5)]);
}

#[test]
fn a_fragment_with_an_explicit_base_is_placed_from_it() {
    let base = video_init().len() as u32 + 1000;
    let tfhd = words(b"tfhd", (0, 0x01), &[1, 0, base]);
    let trun = words(b"trun", (0, 0x201), &[1, 8, 10]);

    let track = read_trafs(&[&traf(&[&tfhd, &trun])]);

    assert_eq!(placed(&track), vec![(1008, 10)]);
}

#[test]
fn a_second_fragment_of_the_track_follows_the_first_unless_it_starts_at_the_moof() {
    let run = words(b"trun", (0, 0x201), &[1, 100, 10]);
    let first = traf(&[&words(b"tfhd", (0, 0), &[1]), &run]);
    let following = traf(&[&words(b"tfhd", (0, 0), &[1]), &run]);
    let from_moof = traf(&[&words(b"tfhd", (0, BASE_IS_MOOF), &[1]), &run]);

    let followed = read_trafs(&[&first, &following]);
    let restarted = read_trafs(&[&first, &from_moof]);

    assert_eq!(placed(&followed), vec![(100, 10), (210, 10)]);
    assert_eq!(placed(&restarted), vec![(100, 10), (100, 10)]);
}

#[test]
fn a_fragment_of_another_track_is_passed_over() {
    let run = words(b"trun", (0, 0x201), &[1, 100, 10]);
    let other = traf(&[&words(b"tfhd", (0, 0), &[2]), &run]);
    let own = traf(&[&words(b"tfhd", (0, 0), &[1]), &run]);

    let track = read_trafs(&[&other, &own]);

    assert_eq!(placed(&track), vec![(100, 10)]);
}

#[test]
fn a_sample_placed_before_the_file_is_refused() {
    let tfhd = words(b"tfhd", (0, BASE_IS_MOOF), &[1]);
    let trun = words(b"trun", (0, 0x201), &[1, i32::MIN.cast_unsigned(), 10]);

    let refused = refusal(&after_init(&[&[&traf(&[&tfhd, &trun])]]));

    assert_eq!(refused, "a sample before the file");
}

#[test]
fn a_base_past_what_a_file_can_hold_is_refused() {
    let tfhd = words(b"tfhd", (0, 0x01), &[1, u32::MAX, u32::MAX]);
    let trun = words(b"trun", (0, 0x201), &[1, 0, 10]);

    let read = read(&after_init(&[&[&traf(&[&tfhd, &trun])]]));

    assert!(read.is_err());
}

#[test]
fn a_fragment_whose_fields_are_cut_short_is_refused_at_every_length() {
    let tfhd = words(b"tfhd", (0, BASE_IS_MOOF | 0x3b), &[1, 0, 900, 1, 7, 9, 0]);
    let tfdt = words(b"tfdt", (1, 0), &[0, 5]);
    let trun = words(b"trun", (0, 0xf05), &[2, 50, 0, 3, 10, 0, 5, 4, 20, 0, 6]);
    let fields = [tfhd, tfdt, trun];
    let shortened = |index: usize, length: usize| {
        let mut parts = fields.clone();
        let kind = *fields[index][4..].first_chunk().unwrap();
        parts[index] = boxed(&kind, &[&fields[index][8..8 + length]]);
        after_init(&[&[&traf(&[&parts[0], &parts[1], &parts[2]])]])
    };

    let read_short: Vec<(usize, usize)> = (0..fields.len())
        .flat_map(|index| (0..fields[index].len() - 8).map(move |length| (index, length)))
        .filter(|(index, length)| read(&shortened(*index, *length)).is_ok())
        .collect();

    assert_eq!(read_short, vec![]);
    assert!(read(&shortened(2, fields[2].len() - 8)).is_ok());
}
