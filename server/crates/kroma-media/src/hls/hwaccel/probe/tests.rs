use super::super::devices::{NVENC, QSV, V4L2M2M, VAAPI};
use super::*;

const SOFTWARE_ONLY: &[u8] = b"V..... libx264 libx264 H.264\nV..... libx265 libx265\n";

#[test]
fn a_build_with_no_hardware_encoder_names_the_build_as_the_reason() {
    let surveyed = survey(SOFTWARE_ONLY);

    assert!(surveyed.usable.is_empty());
    assert_eq!(surveyed.automatic.accel, SOFTWARE);
    assert!(
        surveyed
            .automatic
            .reason
            .starts_with("this ffmpeg build lists no hardware H.264 encoder"),
        "{}",
        surveyed.automatic.reason
    );
}

#[test]
fn only_encoders_the_build_actually_lists_are_tried() {
    let vaapi_only = b"V..... libx264 libx264\nV..... h264_vaapi VAAPI H.264\n".as_slice();

    assert_eq!(candidates(vaapi_only), vec![VAAPI]);
}

#[test]
fn qsv_is_tried_before_vaapi_on_a_build_that_has_both() {
    let both = b"V..... h264_vaapi VAAPI\nV..... h264_qsv QSV\nV..... h264_nvenc NVENC\n";

    assert_eq!(candidates(both.as_slice()), vec![QSV, VAAPI, NVENC]);
}

#[test]
fn the_v4l2_encoder_is_tried_on_a_build_that_lists_it() {
    let arm = b"V..... libx264 libx264\nV..... h264_v4l2m2m V4L2 mem2mem H.264\n".as_slice();

    assert_eq!(candidates(arm), vec![V4L2M2M]);
}

#[test]
fn every_device_can_be_pinned_by_the_label_it_is_logged_under() {
    for accel in BY_TRUST.into_iter().chain([SOFTWARE]) {
        assert_eq!(pinned(accel.label()), Some(accel));
    }
}

#[test]
fn none_pins_the_software_path_and_an_unknown_label_pins_nothing() {
    assert_eq!(
        pinned("none").map(held_to).unwrap().reason,
        "pinned by KROMA_HWACCEL=software"
    );
    assert_eq!(pinned("quantum"), None);
}

fn host_with(usable: &[HwAccel]) -> Survey {
    Survey {
        usable: usable.to_vec(),
        automatic: automatic(usable, &["nvenc: no card".to_owned()]),
    }
}

#[test]
fn the_first_encoder_that_passed_its_test_is_the_automatic_one() {
    let chosen = decide(&host_with(&[QSV, VAAPI]), None);

    assert_eq!(chosen.accel, QSV);
    assert_eq!(chosen.reason, "h264_qsv encoded a test frame");
}

#[test]
fn a_host_where_every_encoder_failed_says_why_it_is_on_the_cpu() {
    let chosen = decide(&host_with(&[]), None);

    assert_eq!(chosen.accel, SOFTWARE);
    assert!(
        chosen.reason.contains("nvenc: no card"),
        "{}",
        chosen.reason
    );
}

#[test]
fn an_operator_takes_a_usable_encoder_over_the_automatic_one() {
    let chosen = decide(&host_with(&[QSV, VAAPI]), Some(VAAPI));

    assert_eq!(chosen.accel, VAAPI);
    assert_eq!(chosen.reason, "vaapi is chosen in the settings");
}

#[test]
fn an_operator_can_always_choose_the_software_path() {
    let chosen = decide(&host_with(&[QSV]), Some(SOFTWARE));

    assert_eq!(chosen.accel, SOFTWARE);
}

#[test]
fn a_chosen_encoder_this_host_cannot_use_falls_back_and_says_so() {
    let chosen = decide(&host_with(&[QSV]), Some(V4L2M2M));

    assert_eq!(chosen.accel, QSV);
    assert!(
        chosen
            .reason
            .starts_with("v4l2m2m is chosen in the settings and is not usable"),
        "{}",
        chosen.reason
    );
}

#[test]
fn the_test_encode_asks_the_device_for_three_frames_and_keeps_nothing() {
    let cmd = test_encode(V4L2M2M);
    let args: Vec<String> = cmd
        .get_args()
        .map(|arg| arg.to_string_lossy().into_owned())
        .collect();
    let line = args.join(" ");

    assert_eq!(cmd.get_program(), "ffmpeg");
    assert!(line.contains(TEST_SOURCE), "{line}");
    assert!(
        line.ends_with("-frames:v 3 -c:v h264_v4l2m2m -b:v 1000k -f null -"),
        "{line}"
    );
}

#[test]
fn an_encoder_that_is_out_of_reach_is_refused_before_ffmpeg_is_asked() {
    if let Err(why) = V4L2M2M.device().reachable() {
        assert_eq!(usable(V4L2M2M), Err(why));
    }
}

#[test]
fn an_operators_choice_is_kept_by_label_and_any_other_word_gives_it_back() {
    choose("software");
    let kept = *CHOSEN.read().unwrap();
    choose("Auto");
    let given_back = *CHOSEN.read().unwrap();

    assert_eq!(kept, Some(SOFTWARE));
    assert_eq!(given_back, None);
}

#[test]
fn a_build_with_no_device_is_told_every_encoder_that_was_looked_for() {
    let names = known_encoders();

    for accel in BY_TRUST {
        assert!(names.contains(accel.device().encoder()), "{names}");
    }
}

#[test]
fn the_encoders_a_host_can_use_are_listed_best_first_by_their_labels() {
    let host = host_with(&[QSV, VAAPI]);

    assert_eq!(labels_of(&host), ["qsv", "vaapi"]);
    assert!(labels_of(&host_with(&[])).is_empty());
}
