use super::*;
use crate::services::fingerprint::test_support::print;
use crate::services::markers::test_support::spliced;

#[test]
fn a_segment_two_windows_share_is_found_at_its_place_in_each() {
    let theme = print(400, 7);
    let a = spliced(&[&print(100, 1), &theme, &print(200, 2)]);
    let b = spliced(&[&print(40, 3), &theme, &print(260, 4)]);

    let runs = shared_runs(&a, &b, 120);

    assert_eq!(runs.len(), 1);
    assert!(runs[0].a.start.abs_diff(100) <= 2, "{runs:?}");
    assert!(runs[0].b.start.abs_diff(40) <= 2, "{runs:?}");
    assert!(runs[0].a.len().abs_diff(400) <= 4, "{runs:?}");
}

#[test]
fn a_sting_at_the_start_does_not_hide_a_theme_after_a_cold_open() {
    let sting = print(160, 7);
    let theme = print(400, 8);
    let a = spliced(&[&sting, &print(300, 1), &theme]);
    let b = spliced(&[&sting, &print(900, 2), &theme]);

    let runs = shared_runs(&a, &b, 120);

    let starts: Vec<(usize, usize)> = runs.iter().map(|r| (r.a.start, r.b.start)).collect();
    assert_eq!(runs.len(), 2, "{starts:?}");
    assert!(starts.iter().any(|&(x, y)| x <= 2 && y <= 2), "{starts:?}");
    assert!(
        starts
            .iter()
            .any(|&(x, y)| x.abs_diff(460) <= 2 && y.abs_diff(1060) <= 2),
        "{starts:?}"
    );
}

#[test]
fn a_title_sequence_cut_longer_in_one_episode_is_one_stretch() {
    let (opening, rest) = (print(144, 7), print(640, 8));
    let a = spliced(&[&print(100, 1), &opening, &rest, &print(200, 2)]);
    let b = spliced(&[
        &print(40, 3),
        &opening,
        &print(56, 9),
        &rest,
        &print(260, 4),
    ]);

    let runs = shared_runs(&a, &b, 120);

    assert_eq!(runs.len(), 1, "{runs:?}");
    assert!(runs[0].a.start.abs_diff(100) <= 2, "{runs:?}");
    assert!(runs[0].a.end.abs_diff(884) <= 4, "{runs:?}");
    assert!(runs[0].b.end.abs_diff(880) <= 4, "{runs:?}");
}

#[test]
fn a_title_sequence_with_other_sound_over_its_middle_is_one_stretch() {
    let (opening, over, rest) = (print(200, 7), print(64, 5), print(400, 8));
    let a = spliced(&[&print(100, 1), &opening, &over, &rest, &print(200, 2)]);
    let b = spliced(&[
        &print(40, 3),
        &opening,
        &print(64, 6),
        &rest,
        &print(260, 4),
    ]);

    let runs = shared_runs(&a, &b, 120);

    assert_eq!(runs.len(), 1, "{runs:?}");
    assert!(runs[0].a.end.abs_diff(764) <= 4, "{runs:?}");
}

#[test]
fn a_title_sequence_that_drifts_a_second_at_a_time_is_one_stretch() {
    let parts = [print(300, 7), print(200, 8), print(120, 9), print(300, 10)];
    let a = spliced(&[
        &print(100, 1),
        &parts[0],
        &parts[1],
        &parts[2],
        &parts[3],
        &print(200, 2),
    ]);
    let b = spliced(&[
        &print(40, 3),
        &parts[0],
        &print(10, 4),
        &parts[1],
        &print(16, 5),
        &parts[2],
        &print(10, 6),
        &parts[3],
        &print(200, 11),
    ]);

    let runs = shared_runs(&a, &b, 120);

    assert_eq!(runs.len(), 1, "{runs:?}");
    assert!(runs[0].a.start.abs_diff(100) <= 2, "{runs:?}");
    assert!(runs[0].a.end.abs_diff(1020) <= 4, "{runs:?}");
    assert!(runs[0].b.end.abs_diff(996) <= 4, "{runs:?}");
}

#[test]
fn two_shared_stretches_a_scene_apart_stay_two() {
    let (sting, theme) = (print(160, 7), print(400, 8));
    let a = spliced(&[&sting, &print(240, 1), &theme]);
    let b = spliced(&[&sting, &print(200, 2), &theme]);

    let runs = shared_runs(&a, &b, 120);

    assert_eq!(runs.len(), 2, "{runs:?}");
}

#[test]
fn a_copy_with_a_few_bits_flipped_on_every_item_still_matches() {
    let theme = print(400, 7);
    let worn: Vec<u32> = theme.iter().map(|v| v ^ 0b1010_0001).collect();
    let a = spliced(&[&print(100, 1), &theme]);
    let b = spliced(&[&print(60, 2), &worn]);

    let runs = shared_runs(&a, &b, 120);

    assert_eq!(runs.len(), 1, "{runs:?}");
}

#[test]
fn a_copy_with_half_its_bits_flipped_is_not_the_same_audio() {
    let theme = print(400, 7);
    let other: Vec<u32> = theme.iter().map(|v| v ^ 0x0F0F_0F0F).collect();

    let runs = shared_runs(&theme, &other, 120);

    assert!(runs.is_empty(), "{runs:?}");
}

#[test]
fn unrelated_windows_share_nothing() {
    let runs = shared_runs(&print(800, 1), &print(800, 2), 60);

    assert!(runs.is_empty(), "{runs:?}");
}

#[test]
fn silence_that_lines_up_perfectly_is_never_a_match() {
    let silence = vec![0x5555_5555u32; 600];
    let a = spliced(&[&print(100, 1), &silence]);
    let b = spliced(&[&print(100, 2), &silence]);

    let runs = shared_runs(&a, &b, 60);

    assert!(runs.is_empty(), "{runs:?}");
}

#[test]
fn a_shared_stretch_shorter_than_asked_for_is_left_out() {
    let theme = print(100, 7);
    let a = spliced(&[&print(100, 1), &theme, &print(100, 2)]);
    let b = spliced(&[&print(50, 3), &theme, &print(100, 4)]);

    let runs = shared_runs(&a, &b, 150);

    assert!(runs.is_empty(), "{runs:?}");
}

#[test]
fn an_empty_window_shares_nothing_with_anything() {
    let runs = (
        shared_runs(&[], &print(300, 1), 10),
        shared_runs(&[], &[], 10),
    );

    assert!(runs.0.is_empty() && runs.1.is_empty());
}

fn run(a: Range<usize>, b: Range<usize>) -> Run {
    Run { a, b }
}

#[test]
fn two_stretches_are_one_when_little_lies_between_them_on_one_side_or_the_same_on_both() {
    let one = |gap_a: usize, gap_b: usize| {
        continues(&run(0..100, 0..100), &run(92 + gap_a..200, 92 + gap_b..200))
    };

    for (gap_a, gap_b) in [(32, 128), (128, 32), (33, 33), (33, 35), (128, 126), (0, 8)] {
        assert!(one(gap_a, gap_b), "{gap_a} and {gap_b}");
    }
    for (gap_a, gap_b) in [(33, 128), (33, 36), (32, 129), (129, 129)] {
        assert!(!one(gap_a, gap_b), "{gap_a} and {gap_b}");
    }
    assert!(!continues(&run(0..100, 0..100), &run(91..200, 100..200)));
}

#[test]
fn a_hole_is_covered_when_no_more_than_a_stitch_is_left_open_anywhere() {
    let hole = 100..300;
    let open = |pieces: &[Range<usize>]| !covered(&hole, pieces);

    assert!(!open(&[124..200, 224..276]));
    assert!(open(&[125..200, 224..276]));
    assert!(open(&[124..200, 225..276]));
    assert!(open(&[124..200, 224..275]));
    assert!(
        !open(&[100..276, 120..130]),
        "a piece inside another one takes nothing back"
    );
}

#[test]
fn a_good_stretch_bridges_three_and_a_half_seconds_of_other_sound() {
    let around =
        |other: usize| good_stretches(&[vec![0; 20], vec![32; other], vec![0; 20]].concat());

    assert_eq!(around(24), vec![0..64]);
    assert_eq!(around(25), vec![0..18, 47..65]);
}

#[test]
fn items_match_up_to_ten_bits_wrong_on_the_average_of_their_neighbours() {
    assert_eq!(smoothed_below(&[10; 9]), [true; 9]);
    assert_eq!(smoothed_below(&[11; 9]), [false; 9]);
    assert_eq!(smoothed_below(&[32, 0, 0, 0, 0, 0]), [true; 6]);
}

#[test]
fn a_shift_needs_six_items_in_common_and_stands_apart_from_a_stronger_one() {
    let (six, five) = (print(6, 7), print(5, 7));
    assert_eq!(peak_shifts(&six, &six), [0]);
    assert!(peak_shifts(&five, &five).is_empty());

    let (loud, quiet) = (print(12, 1), print(8, 2));
    let b = spliced(&[&loud, &quiet]);
    let apart = |silence: usize| peak_shifts(&spliced(&[&loud, &vec![0; silence], &quiet]), &b);
    assert_eq!(apart(16), [0]);
    assert_eq!(apart(17), [0, 17]);
}

#[test]
fn variety_is_the_share_of_items_that_differ_from_the_one_before() {
    assert_eq!(variety(&[1, 1, 2, 2]), 0.25);
    assert_eq!(variety(&[]), 0.0);
}

#[test]
fn a_window_that_is_all_shared_is_one_stretch_from_its_first_item_to_its_last() {
    let whole = print(24, 7);

    assert_eq!(shared_runs(&whole, &whole, 24), [run(0..24, 0..24)]);
    assert!(shared_runs(&whole, &whole, 25).is_empty());
}

#[test]
fn windows_that_never_meet_at_a_shift_share_nothing_there() {
    let (long, short) = (print(100, 7), print(40, 7));

    assert_eq!(runs_at(&long, &short, 0), [run(0..40, 0..40)]);
    for shift in [-41, -40, 100, 101] {
        assert!(runs_at(&long, &short, shift).is_empty(), "{shift}");
    }
}

#[test]
fn audio_that_changes_at_every_second_item_is_varied_enough_to_match() {
    let held = |changes: usize| -> Vec<u32> {
        let every = print(48, 7);
        (0..48).map(|i| every[(i / 2).min(changes)]).collect()
    };
    let shared = |items: Vec<u32>| runs_at(&items, &items, 0).len();
    let varied = spliced(&[&print(2, 9), &held(23)]);

    assert_eq!(variety(&varied), 0.5);
    assert_eq!((shared(varied), shared(held(23))), (1, 0));
}

#[test]
fn a_single_item_that_matches_is_a_stretch_of_one() {
    assert_eq!(good_stretches(&[0]), vec![0..1]);
    assert_eq!(good_stretches(&[]), Vec::<Range<usize>>::new());
}

#[test]
fn stretches_that_only_touch_do_not_overlap() {
    assert!(overlaps(&(0..5), &(4..9)) && overlaps(&(4..9), &(0..5)));
    assert!(!overlaps(&(0..5), &(5..9)) && !overlaps(&(5..9), &(0..5)));
}

#[test]
fn a_piece_of_a_hole_counts_from_twenty_four_items_on() {
    let theme = print(200, 7);
    let prints = Prints {
        a: &theme,
        b: &theme,
    };

    assert_eq!(hole_pieces(prints, &(50..74), 0..=0), vec![50..74]);
    assert!(hole_pieces(prints, &(50..73), 0..=0).is_empty());
}

#[test]
fn a_hole_is_bridged_when_both_windows_have_one_and_play_the_same_over_it() {
    let theme = print(900, 7);
    let prints = Prints {
        a: &theme,
        b: &theme,
    };
    let before = run(0..100, 0..100);
    let one = |a: usize, b: usize| bridges(prints, &before, &run(a..900, b..900));

    assert!(one(585, 585), "the longest hole");
    assert!(!one(586, 586), "a longer one");
    assert!(
        one(200, 140) && one(140, 200),
        "sixty items cut from either"
    );
    assert!(!one(200, 139) && !one(139, 200), "sixty-one");
    assert!(!one(130, 100) && !one(100, 130), "no hole in one of them");
}
