use super::super::hwaccel::devices::SOFTWARE;
use super::super::naming::contains;
use super::super::software::Effort;
use super::super::{AudioMode, Rung};
use super::*;

#[test]
fn the_keyframe_cadence_is_measured_from_the_first_frame_out() {
    let dir = kroma_testing::temp_dir("hls-cadence");
    let keyed = dir.path().join("keyed.mp4");
    let written = std::process::Command::new("ffmpeg")
        .args(["-v", "error", "-nostdin", "-y"])
        .args(input::generated("testsrc=size=64x48:rate=10:duration=26"))
        .args(["-output_ts_offset", "3600", "-copyts"])
        .args(["-c:v", "libx264", "-preset", "ultrafast", "-g", "600"])
        .args(["-force_key_frames", &keyframe_cadence()])
        .arg(&keyed)
        .status()
        .expect("run ffmpeg");
    assert!(written.success());

    assert_eq!(keyframes_from_the_first(&keyed), [0, 2, 4, 6, 12, 18, 24]);
}

fn keyframes_from_the_first(film: &Path) -> Vec<i64> {
    let out = std::process::Command::new("ffprobe")
        .args(["-v", "error", "-select_streams", "v:0"])
        .args(["-skip_frame", "nokey", "-show_entries", "frame=pts_time"])
        .args(["-of", "csv=p=0"])
        .args(input::file(film))
        .output()
        .expect("run ffprobe");
    let seconds: Vec<f64> = String::from_utf8_lossy(&out.stdout)
        .lines()
        .filter_map(|line| line.trim_end_matches(',').parse().ok())
        .collect();
    let first = seconds.first().copied().unwrap_or_default();
    seconds
        .iter()
        .map(|second| (second - first).round() as i64)
        .collect()
}

#[test]
fn segments_carry_no_index_so_each_one_opens_on_its_keyframe_s_own_time() {
    let mut cmd = Command::new("ffmpeg");

    hls_output(
        &mut cmd,
        Path::new("session"),
        (2.0, "independent_segments"),
    );

    let args: Vec<String> = cmd
        .as_std()
        .get_args()
        .map(|arg| arg.to_string_lossy().into_owned())
        .collect();
    assert!(
        args.windows(2)
            .any(|pair| pair == ["-hls_segment_options", "movflags=+skip_sidx"])
    );
}

const ON_THE_CPU: Pipeline = Pipeline {
    accel: SOFTWARE,
    effort: Effort::Quality,
};

fn remux(video: VideoMode, audio: AudioMode) -> Remux<'static> {
    Remux {
        input: Path::new("/media/film.mkv"),
        audio: 2,
        mode: StreamMode::new(video, audio),
        speech: None,
        start_secs: 0.0,
        pace: Pace::Steady,
        pipeline: ON_THE_CPU,
        prelude: false,
    }
}

fn line_of(remux: &Remux<'_>) -> String {
    let command = remux.command(Path::new("/cache/session"));
    let args: Vec<_> = command
        .as_std()
        .get_args()
        .map(|arg| arg.to_string_lossy().into_owned())
        .collect();
    args.join(" ")
}

#[test]
fn a_picture_that_is_copied_is_neither_decoded_nor_filtered() {
    let line = line_of(&remux(VideoMode::Copy, AudioMode::Copy));

    assert!(
        line.starts_with("-v error -nostdin -threads 1 -copytb 1 "),
        "{line}"
    );
    assert!(line.contains(" -c:v copy -c:a copy "), "{line}");
    assert!(!line.contains("-vf"), "{line}");
    assert!(!line.contains("-force_key_frames"), "{line}");
}

#[test]
fn a_picture_that_is_re_encoded_is_keyed_and_fitted_in_the_box_asked_for() {
    let whole = line_of(&remux(VideoMode::H264, AudioMode::Copy));
    let fitted = line_of(&remux(VideoMode::H264At(Rung::P720), AudioMode::Copy));

    assert!(whole.contains("-c:v libx264"), "{whole}");
    assert!(whole.contains("-force_key_frames expr:"), "{whole}");
    assert!(!whole.contains("-vf"), "{whole}");
    assert!(fitted.contains("-vf scale=w=1280:h=720:"), "{fitted}");
}

#[test]
fn a_soundtrack_is_filtered_only_where_the_mode_levels_it() {
    let plain = line_of(&remux(VideoMode::Copy, AudioMode::Aac));
    let night = line_of(&remux(VideoMode::Copy, AudioMode::AacNight));

    assert!(plain.contains("-c:a aac"), "{plain}");
    assert!(!plain.contains("-af"), "{plain}");
    assert!(night.contains("-af acompressor="), "{night}");
}

#[test]
fn a_film_whose_speech_is_loud_is_made_quieter_before_it_is_levelled() {
    let told = |audio| Remux { speech: Some(-21.0), ..remux(VideoMode::Copy, audio) };

    let night = line_of(&told(AudioMode::AacNight));
    let plain = line_of(&told(AudioMode::Aac));

    assert!(night.contains("-af volume=0.501,acompressor="), "{night}");
    assert!(!plain.contains("-af"), "{plain}");
}

#[test]
fn the_audio_track_asked_for_is_the_one_muxed_with_the_picture() {
    let line = line_of(&remux(VideoMode::Copy, AudioMode::Copy));

    assert!(line.contains("-map 0:v:0 -map 0:a:2 "), "{line}");
}

#[test]
fn a_remux_from_a_later_second_seeks_before_the_input_and_keeps_its_clock() {
    let seeking = Remux {
        start_secs: 62.5,
        ..remux(VideoMode::Copy, AudioMode::Copy)
    };

    let from_the_top = line_of(&remux(VideoMode::Copy, AudioMode::Copy));
    let line = line_of(&seeking);

    let seek = line.find("-noaccurate_seek -ss 62.500").unwrap();
    let input = line.find("/media/film.mkv").unwrap();
    let clock = line.find("-copyts -start_at_zero").unwrap();
    assert!(seek < input && input < clock, "{line}");
    assert!(!from_the_top.contains("-ss"), "{from_the_top}");
    assert!(!from_the_top.contains("-copyts"), "{from_the_top}");
}

#[test]
fn a_film_is_read_at_the_pace_this_ffmpeg_keeps() {
    let bursting = Remux {
        pace: Pace::Burst,
        ..remux(VideoMode::Copy, AudioMode::Copy)
    };

    let line = line_of(&bursting);
    let without = line_of(&remux(VideoMode::Copy, AudioMode::Copy));

    assert!(
        line.contains("-readrate 2.0 -readrate_initial_burst 60 "),
        "{line}"
    );
    assert!(!without.contains("burst"), "{without}");
}

#[test]
fn everything_a_remux_writes_lands_in_its_session() {
    let line = line_of(&remux(VideoMode::Copy, AudioMode::Copy));

    assert!(
        line.contains("-progress /cache/session/progress "),
        "{line}"
    );
    assert!(
        line.contains("-hls_segment_filename /cache/session/seg_%05d.m4s "),
        "{line}"
    );
    assert!(line.ends_with(" /cache/session/index.m3u8"), "{line}");
}

#[test]
fn a_prelude_is_cut_by_the_clock_out_of_the_same_tracks_as_the_segments() {
    let with_prelude = Remux {
        start_secs: 62.5,
        prelude: true,
        ..remux(VideoMode::Copy, AudioMode::AacNight)
    };

    let line = line_of(&with_prelude);

    let (segments, prelude) = line
        .split_once(" /cache/session/index.m3u8 ")
        .expect("two outputs");
    let (tracks, _) = prelude
        .split_once(" -to 67.100 -f hls -hls_time 0.5 ")
        .expect("an end");
    assert!(
        tracks.starts_with("-map 0:v:0 -map 0:a:2 -c:v copy -af "),
        "{tracks}"
    );
    assert!(segments.contains(tracks), "{segments}");
    assert!(
        prelude.contains(" -hls_flags split_by_time+temp_file "),
        "{prelude}"
    );
    assert!(
        prelude.ends_with(" /cache/session/prelude/index.m3u8"),
        "{prelude}"
    );
    assert!(!line_of(&remux(VideoMode::Copy, AudioMode::Copy)).contains("prelude"));
}

#[test]
fn an_ffmpeg_that_refuses_its_arguments_says_so_in_what_it_printed() {
    let printed = ffmpeg_output(&["-no_such_option"]);

    assert!(contains(&printed, b"no_such_option"));
}
