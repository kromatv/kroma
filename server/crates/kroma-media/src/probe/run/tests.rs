use std::os::unix::process::ExitStatusExt;
use std::process::ExitStatus;

use super::*;

fn reason_of(outcome: Outcome) -> String {
    match outcome {
        Outcome::Unreadable(reason) => reason,
        Outcome::Read(_) => panic!("a refusal must not read as a description"),
        Outcome::NotProbed => panic!("a refusal must not read as a missing probe"),
        Outcome::Killed => panic!("a refusal must not read as a killed probe"),
    }
}

#[test]
fn a_file_ffprobe_refuses_is_unreadable_and_keeps_ffprobes_own_reason() {
    let path = Path::new("/media/Dune (2021)/dune.mkv");
    let stderr = b"/media/Dune (2021)/dune.mkv: Invalid data found when processing input\n";

    let reason = reason_of(outcome_of(path, Some(1), b"", stderr));

    assert_eq!(reason, "Invalid data found when processing input");
}

#[test]
fn the_reason_never_carries_the_path_the_client_is_not_shown() {
    let path = Path::new("/srv/media/private/x.mkv");
    let stderr = b"/srv/media/private/x.mkv: moov atom not found\n";

    let reason = reason_of(outcome_of(path, Some(1), b"", stderr));

    assert!(!reason.contains("/srv/media"), "{reason}");
}

#[test]
fn a_refusal_with_nothing_to_say_still_names_the_status_it_failed_with() {
    let path = Path::new("/media/x.mkv");

    assert_eq!(
        reason_of(outcome_of(path, Some(183), b"", b"  \n")),
        "ffprobe exited with status 183"
    );
}

fn ran(status: i32, stdout: &[u8]) -> std::io::Result<Output> {
    Ok(Output {
        status: ExitStatus::from_raw(status),
        stdout: stdout.to_vec(),
        stderr: Vec::new(),
    })
}

#[test]
fn a_probe_a_signal_took_is_no_verdict_about_the_file() {
    let killed = described(Path::new("/media/x.mkv"), ran(9, b""));

    assert!(killed.is_none());
}

#[test]
fn a_reason_longer_than_the_cap_is_cut_to_it() {
    let path = Path::new("/media/x.mkv");
    let stderr = "e".repeat(REASON_CHARS * 2).into_bytes();

    let reason = reason_of(outcome_of(path, Some(1), b"", &stderr));

    assert_eq!(reason.chars().count(), REASON_CHARS);
}

#[test]
fn output_kroma_cannot_parse_is_not_the_files_fault() {
    let never_ran = Err(std::io::ErrorKind::NotFound.into());

    for ran in [ran(0, b"not json"), never_ran] {
        let guessed = described(Path::new("/media/x.webm"), ran).expect("a guess");

        assert_eq!(guessed.video.map(|v| v.codec), Some("vp9".to_string()));
        assert!(guessed.unreadable.is_none());
    }
}

#[test]
fn a_described_file_comes_back_with_its_streams_and_no_fault() {
    let stdout =
        br#"{"streams":[{"codec_type":"video","codec_name":"hevc","width":3840,"height":2160}]}"#;

    let outcome = outcome_of(Path::new("/media/x.mkv"), Some(0), stdout, b"");

    let Outcome::Read(result) = outcome else {
        panic!("a parsable description must read as one");
    };
    assert_eq!(
        result.video.as_ref().map(|v| v.codec.as_str()),
        Some("hevc")
    );
    assert!(result.unreadable.is_none());
}

#[test]
fn without_ffprobe_the_container_extension_still_names_a_codec() {
    let guessed = probe_file(Path::new("/media/x.webm"), false).expect("a guess");

    assert_eq!(guessed.video.map(|v| v.codec), Some("vp9".to_string()));
    assert!(guessed.unreadable.is_none());
}

#[test]
fn a_container_nothing_recognises_guesses_nothing() {
    let guessed = probe_file(Path::new("/media/x.bin"), false).expect("a guess");

    assert_eq!(guessed.video.map(|v| v.codec), Some("unknown".to_string()));
}
#[test]
fn a_film_on_disk_is_described_by_what_it_holds() {
    let dir = kroma_testing::temp_dir("probe-run");
    let clip = kroma_testing::clip(dir.path());

    let probed = probe_file(&clip, Ffprobe::default().is_available()).expect("a description");

    let video = probed.video.expect("a picture");
    assert_eq!(video.codec, "h264");
    assert_eq!((video.width, video.height), (Some(320), Some(180)));
    assert_eq!(probed.audio_tracks[0].codec, "aac");
    assert!(probed.unreadable.is_none());
}

#[test]
fn a_machine_with_no_ffprobe_is_told_from_one_that_has_it() {
    let both = [Ffprobe::default(), Ffprobe::absent()];

    let missing_before = both.each_ref().map(Ffprobe::is_missing);
    let found = both.each_ref().map(Ffprobe::is_available);
    let missing_after = both.each_ref().map(Ffprobe::is_missing);

    assert_eq!(missing_before, [false, true]);
    assert_eq!(found, [true, false]);
    assert_eq!(missing_after, [false, true]);
}

#[test]
fn a_film_s_length_is_read_without_describing_it() {
    let dir = kroma_testing::temp_dir("probe-duration");
    let clip = kroma_testing::clip(dir.path());

    let length = probe_duration_ms(&clip).expect("a length");

    assert!((4_900..=5_200).contains(&length), "{length} ms");
}

#[test]
fn a_file_that_is_not_media_carries_the_reason_and_no_length() {
    let dir = kroma_testing::temp_dir("probe-not-media");
    let notes = dir.path().join("notes.mkv");
    std::fs::write(&notes, "not a film").unwrap();

    let probed = probe_file(&notes, true).expect("a verdict");

    assert!(probed.unreadable.is_some());
    assert!(probed.video.is_none());
    assert_eq!(probe_duration_ms(&notes), None);
}

#[test]
fn each_container_guesses_the_codec_it_most_often_carries() {
    let guesses = [
        ("film.MKV", "h264"),
        ("film.mp4", "h264"),
        ("film.avi", "mpeg4"),
        ("film", "unknown"),
    ];

    for (name, codec) in guesses {
        let guessed = probe_file(Path::new(name), false).and_then(|probed| probed.video);

        assert_eq!(guessed.map(|video| video.codec), Some(codec.to_string()));
    }
}

#[test]
fn a_file_says_how_long_it_lasts_or_nothing() {
    let lengths = [&b"5.0215\n"[..], b"0.000", b"-1", b"N/A"].map(crate::probe::duration_of);

    assert_eq!(lengths, [Some(5021), None, None, None]);
}
