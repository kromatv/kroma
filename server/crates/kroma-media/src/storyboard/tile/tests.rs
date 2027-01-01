use super::*;
use crate::storyboard::Plan;

fn grab(input: &Path, scratch: &Path, cancel: Cancel) -> Result<(), String> {
    let grabber = Grabber {
        input: input.to_str().unwrap(),
        decode: Decode::Keyframes,
        drawing: Drawing::Tile,
        need: Footprint::LIGHT,
        cancel,
    };
    grabber.grab(&Plan::for_duration(5.0).seconds(), scratch)
}

#[test]
fn a_film_no_tile_of_which_could_be_read_says_why() {
    let scratch = kroma_testing::temp_dir("tile-none");

    let refused = grab(
        Path::new("/films/nothing-here.mkv"),
        scratch.path(),
        &|| false,
    );

    assert!(refused.unwrap_err().contains("nothing-here.mkv"));
}

fn taking(software: [Option<u64>; 2], hardware: [Option<u64>; 2]) -> Decode {
    let mut software = software.into_iter();
    let mut hardware = hardware.into_iter();
    quicker(|decode| {
        let took = match decode {
            Decode::Hardware => hardware.next(),
            Decode::Keyframes => software.next(),
        };
        took.flatten().map(Duration::from_millis)
    })
}

#[test]
fn hardware_is_kept_only_where_its_best_run_clearly_beats_the_best_in_software() {
    let far_ahead = taking([Some(900), Some(400)], [Some(950), Some(100)]);
    let barely_ahead = taking([Some(400), Some(900)], [Some(399), Some(900)]);
    let failing = taking([Some(400), Some(400)], [None, None]);

    assert_eq!(far_ahead, Decode::Hardware);
    assert_eq!(barely_ahead, Decode::Keyframes);
    assert_eq!(failing, Decode::Keyframes);
}

#[test]
fn a_decode_path_states_its_own_input_flags() {
    assert_eq!(Decode::Hardware.args(), ["-hwaccel", "auto"]);
    assert_eq!(Decode::Keyframes.args(), ["-skip_frame", "nokey"]);
}

#[test]
fn a_cell_is_named_by_its_position_so_the_montage_reads_them_in_order() {
    assert_eq!(Drawing::Tile.name_of(0), "px_0000.png");
    assert_eq!(Drawing::Tile.name_of(239), "px_0239.png");
    assert_eq!(Drawing::Tile.name_of(0), Drawing::Tile.pattern().replace("%04d", "0000"));
    assert_eq!(Drawing::Tile.name_of(239), Drawing::Tile.pattern().replace("%04d", "0239"));
}

#[test]
fn every_tile_of_the_plan_lands() {
    let scratch = kroma_testing::temp_dir("tile-grab");
    let input = kroma_testing::clip(scratch.path());

    grab(&input, scratch.path(), &|| false).unwrap();

    let landed = |tile| scratch.path().join(Drawing::Tile.name_of(tile)).exists();
    assert!((0..Plan::for_duration(5.0).count).all(landed));
}

#[test]
fn a_pass_cancelled_before_it_starts_grabs_nothing_and_says_so() {
    let scratch = kroma_testing::temp_dir("tile-cancel");
    let input = kroma_testing::clip(scratch.path());

    let refused = grab(&input, scratch.path(), &|| true);

    assert_eq!(refused, Err("no tiles produced".to_string()));
}

#[test]
fn a_sheet_with_no_gap_in_it_is_left_exactly_as_it_was() {
    let scratch = kroma_testing::temp_dir("tile-nogap");
    for index in 0..3 {
        std::fs::write(scratch.path().join(Drawing::Tile.name_of(index)), b"tile").unwrap();
    }

    fill_gaps(scratch.path(), 3);

    for index in 0..3 {
        assert_eq!(
            std::fs::read(scratch.path().join(Drawing::Tile.name_of(index))).unwrap(),
            b"tile"
        );
    }
}

#[test]
fn a_seek_that_produced_nothing_is_backfilled_so_the_cells_after_it_hold() {
    let scratch = kroma_testing::temp_dir("tile-gap");
    std::fs::write(scratch.path().join(Drawing::Tile.name_of(1)), b"tile").unwrap();

    fill_gaps(scratch.path(), 3);

    assert!(scratch.path().join(Drawing::Tile.name_of(0)).exists());
    assert!(scratch.path().join(Drawing::Tile.name_of(2)).exists());
    assert_eq!(
        std::fs::read(scratch.path().join(Drawing::Tile.name_of(1))).unwrap(),
        b"tile"
    );
}

#[test]
fn the_worker_count_stays_inside_the_band_whatever_the_box_reports() {
    let count = workers();

    assert!((2..=MAX_WORKERS).contains(&count));
}

#[test]
fn the_decode_path_is_measured_once_and_the_answer_is_kept() {
    let scratch = kroma_testing::temp_dir("tile-probe");
    let input = kroma_testing::clip(scratch.path());
    let path = input.to_str().unwrap();

    let first = probe(path, 5.0, Footprint::LIGHT);

    assert_eq!(probe(path, 5.0, Footprint::LIGHT), first);
    assert!(race(path, 5.0, Footprint::LIGHT).is_some());
}

#[test]
fn a_box_whose_software_decode_fails_is_never_measured_against_hardware() {
    let absent = "/nowhere/absent.mkv";

    assert_eq!(race(absent, 5.0, Footprint::LIGHT), None);
    assert_eq!(measure(absent, 5.0, Footprint::LIGHT), Decode::Keyframes);
}
