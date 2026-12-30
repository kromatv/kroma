use std::time::Duration;

use kroma_media::ffmpeg_gate::Footprint;

use super::*;
use crate::services::markers::test_support::{credits_clip, disc_credits_clip, scene_clip};

const UNHURRIED: Terms = Terms {
    within: Duration::MAX,
    need: Footprint::LIGHT,
    stop: &|| false,
};
const BY_FFMPEG: (VideoEngine, &Terms) = (VideoEngine::Ffmpeg, &UNHURRIED);
const BY_KV1: (VideoEngine, &Terms) = (VideoEngine::Kv1, &UNHURRIED);

fn frame(fill: u8, text_rows: usize) -> Vec<u8> {
    let mut gray = vec![fill; FRAME_BYTES];
    for row in 0..text_rows {
        let y = (row * 4 + 2) % HEIGHT;
        for x in (0..WIDTH).step_by(3) {
            gray[y * WIDTH + x] = 230;
        }
    }
    gray
}

fn black() -> FrameStats {
    frame_stats(&frame(5, 0))
}

fn credits() -> FrameStats {
    frame_stats(&frame(5, 12))
}

fn scene() -> FrameStats {
    let mut gray = vec![120u8; FRAME_BYTES];
    for (i, p) in gray.iter_mut().enumerate() {
        *p = 90 + (i % 7) as u8 * 5;
    }
    frame_stats(&gray)
}

fn night() -> FrameStats {
    let mut gray = vec![20u8; FRAME_BYTES];
    for (i, p) in gray.iter_mut().enumerate() {
        *p = 15 + (i % 5) as u8 * 3;
    }
    frame_stats(&gray)
}

#[test]
fn text_on_a_dark_ground_scores_dark_and_edgy_while_a_scene_does_neither() {
    assert_eq!(credits().look(FILM_TEXT), Look::Text);
    assert_eq!(credits().look(EPISODE_TEXT), Look::Text);
    assert_eq!(black().look(FILM_TEXT), Look::Black);
    assert_eq!(scene().look(EPISODE_TEXT), Look::Scene);
    assert_ne!(night().look(EPISODE_TEXT), Look::Text);
}

#[test]
fn one_line_of_text_is_an_episode_credit_but_too_sparse_for_a_film() {
    let line = frame_stats(&frame(5, 1));

    assert_eq!(line.look(EPISODE_TEXT), Look::Text);
    assert_eq!(line.look(FILM_TEXT), Look::Scene);
}

#[test]
fn text_over_a_lit_band_is_a_film_credit_but_not_an_episode_one() {
    let mut gray = frame(5, 12);
    gray[68 * WIDTH..].fill(120);

    let lit = frame_stats(&gray);

    assert_eq!(lit.look(FILM_TEXT), Look::Text);
    assert_eq!(lit.look(EPISODE_TEXT), Look::Scene);
}

#[test]
fn the_credits_start_where_the_text_begins_and_the_tail_stays_dark() {
    let mut frames = vec![scene(); 600];
    frames.extend(vec![credits(); 400]);

    assert_eq!(credits_start(&frames), Some(600));
}

#[test]
fn the_start_snaps_back_onto_the_fade_to_black() {
    let mut frames = vec![scene(); 600];
    frames.extend(vec![black(); 3]);
    frames.extend(vec![credits(); 400]);

    assert_eq!(credits_start(&frames), Some(600));
}

#[test]
fn a_scene_after_the_credits_does_not_move_the_start() {
    let mut frames = vec![scene(); 600];
    frames.extend(vec![credits(); 300]);
    frames.extend(vec![scene(); 60]);
    frames.extend(vec![credits(); 40]);

    assert_eq!(credits_start(&frames), Some(600));
}

#[test]
fn an_episode_credits_roll_ends_where_the_scene_after_it_begins() {
    let mut frames = vec![scene(); 400];
    frames.extend(vec![black(); 2]);
    frames.extend(vec![credits(); 30]);
    frames.extend(vec![scene(); 60]);

    assert_eq!(last_credits_run(&frames, 20), Some((400, 432)));
}

#[test]
fn the_last_roll_long_enough_is_the_credits_and_a_short_card_is_not() {
    let mut frames = vec![scene(); 100];
    frames.extend(vec![credits(); 40]);
    frames.extend(vec![scene(); 200]);
    frames.extend(vec![credits(); 25]);
    frames.extend(vec![scene(); 30]);
    frames.extend(vec![credits(); 8]);

    assert_eq!(last_credits_run(&frames, 20), Some((340, 365)));
}

#[test]
fn a_roll_with_a_short_gap_is_one_roll_and_a_picture_has_none() {
    let mut frames = vec![scene(); 50];
    frames.extend(vec![credits(); 12]);
    frames.extend(vec![scene(); 3]);
    frames.extend(vec![credits(); 12]);

    assert_eq!(last_credits_run(&frames, 20), Some((50, 77)));
    assert_eq!(last_credits_run(&vec![night(); 300], 20), None);
}

#[test]
fn a_short_title_card_or_a_dark_ending_is_not_the_credits() {
    let mut card = vec![scene(); 900];
    card.extend(vec![credits(); 30]);
    card.extend(vec![scene(); 70]);
    let mut dark = vec![scene(); 600];
    dark.extend(vec![night(); 400]);

    assert_eq!(credits_start(&card), None);
    assert_eq!(credits_start(&dark), None);
    assert_eq!(credits_start(&[]), None);
}

#[test]
fn a_fifth_of_a_film_is_read_from_five_minutes_to_twenty_five() {
    let read = [200.0, 1_200.0, 5_000.0, 9_000.0].map(tail_length_s);

    assert_eq!(read, [200.0, 300.0, 1_000.0, 1_500.0]);
}

#[test]
fn a_picture_of_nothing_but_credits_is_read_as_credits_from_its_first_frame() {
    let dir = kroma_testing::temp_dir("credits-scan");
    let clip = credits_clip(dir.path(), 70);

    let tail = scan_film_tail(&clip, 70_000, BY_FFMPEG).unwrap();

    assert_eq!(tail.credits_ms(), Some(0));
}

#[test]
fn credits_begin_as_far_into_the_film_as_the_part_that_is_read() {
    let dir = kroma_testing::temp_dir("credits-start");
    let clip = credits_clip(dir.path(), 370);

    let tail = scan_film_tail(&clip, 370_000, BY_KV1).unwrap();

    assert_eq!(tail.credits_ms(), Some(70_000));
}

#[test]
fn a_picture_that_is_a_picture_carries_no_credits_however_long_it_runs() {
    let dir = kroma_testing::temp_dir("credits-scene");
    let clip = scene_clip(dir.path(), 70);

    let tail = scan_film_tail(&clip, 70_000, BY_FFMPEG).unwrap();

    assert_eq!(tail.credits_ms(), None);
}

#[test]
fn a_window_that_opens_past_the_end_of_the_file_decodes_nothing() {
    let dir = kroma_testing::temp_dir("credits-window");
    let clip = scene_clip(dir.path(), 5);

    let refused = [BY_FFMPEG, BY_KV1].map(|given| scan_film_tail(&clip, 3_600_000, given));

    assert!(refused.iter().all(Result::is_err));
}

#[test]
fn a_film_nothing_can_open_fails_the_scan_rather_than_reporting_no_credits() {
    let refused = scan_film_tail(Path::new("/nowhere/absent.mkv"), 70_000, BY_FFMPEG);

    assert!(refused.is_err());
}

#[test]
fn kv1_and_ffmpeg_see_the_same_end_of_a_film() {
    let dir = kroma_testing::temp_dir("credits-engines");
    let clips = [credits_clip(dir.path(), 70), scene_clip(dir.path(), 70)];

    let seen = clips.each_ref().map(|clip| {
        [BY_KV1, BY_FFMPEG].map(|given| scan_tail(clip, 10.0..70.0, given).expect("read a clip"))
    });

    for [by_kv1, by_ffmpeg] in &seen {
        assert_eq!(by_kv1.len(), 60);
        assert_eq!(
            read_looks(by_kv1, FILM_TEXT),
            read_looks(by_ffmpeg, FILM_TEXT)
        );
    }
    assert_eq!(seen[0][0][0].look(FILM_TEXT), Look::Text);
}

#[test]
fn kv1_sees_the_credits_of_a_disc_and_leaves_what_it_does_not_read_to_ffmpeg() {
    let dir = kroma_testing::temp_dir("credits-disc");
    let disc = disc_credits_clip(dir.path(), 70);
    let unread = dir.path().join("credits.avi");
    let copied = Command::new("ffmpeg")
        .args(["-v", "error", "-nostdin"])
        .args(input::file(credits_clip(dir.path(), 70)))
        .args(["-c", "copy"])
        .arg(&unread)
        .status();
    assert!(copied.is_ok_and(|status| status.success()));

    let start = |clip, given| {
        let tail = scan_film_tail(clip, 70_000, given).ok();
        tail.and_then(|tail| tail.credits_ms())
    };

    assert_eq!(start(&disc, BY_KV1), Some(0));
    assert_eq!(start(&disc, BY_FFMPEG), None);
    assert_eq!(start(&unread, BY_KV1), Some(0));
}

#[test]
fn a_heavy_file_is_read_at_a_capped_pace_and_a_light_one_at_full_speed() {
    assert_eq!(readrate(PACE_BYTES_PER_S / 8.0), Some(8.0));
    assert_eq!(readrate(PACE_BYTES_PER_S * 4.0), Some(1.0));
    assert_eq!(readrate(PACE_BYTES_PER_S / 32.0), None);
    assert_eq!(readrate(0.0), None);
}

#[test]
fn a_file_too_heavy_for_a_full_speed_read_tells_the_decoder_its_pace() {
    let dir = kroma_testing::temp_dir("credits-pace");
    let film = dir.path().join("film.mkv");
    std::fs::File::create(&film)
        .and_then(|film| film.set_len(PACE_BYTES_PER_S as u64))
        .unwrap();

    let paced = pace(&film, 8.0);
    let absent = pace(&dir.path().join("absent.mkv"), 8.0);

    assert_eq!(paced, ["-readrate", "8.00"]);
    assert!(absent.is_empty());
}

#[test]
fn the_decoder_seeks_first_keeps_keyframes_only_and_drops_the_sound() {
    let args: Vec<String> = decode_args(Path::new("/media/film.mkv"), 5400.0)
        .into_iter()
        .map(|a| a.to_string_lossy().to_string())
        .collect();
    let at = |flag: &str| args.iter().position(|a| a == flag).unwrap();

    assert!(at("-skip_frame") < at("/media/film.mkv"));
    assert!(at("-ss") < at("/media/film.mkv"));
    assert_eq!(args[at("-ss") + 1], "5400.000");
    assert!(at("-an") > at("/media/film.mkv"));
    assert!(args[at("-vf") + 1].starts_with("fps=1,scale=160:90"));
}

fn seen(dark: f32, edges: f32) -> FrameStats {
    FrameStats { dark, edges }
}

#[test]
fn a_frame_is_black_text_or_a_scene_by_how_dark_and_how_busy_it_is() {
    let looks = [
        ((0.985, 0.002), FILM_TEXT, Look::Black),
        ((0.984, 0.002), FILM_TEXT, Look::Scene),
        ((0.985, 0.003), FILM_TEXT, Look::Scene),
        ((0.6, 0.02), FILM_TEXT, Look::Text),
        ((0.59, 0.02), FILM_TEXT, Look::Scene),
        ((0.6, 0.35), FILM_TEXT, Look::Text),
        ((0.6, 0.36), FILM_TEXT, Look::Scene),
        ((0.85, 0.005), EPISODE_TEXT, Look::Text),
        ((0.84, 0.005), EPISODE_TEXT, Look::Scene),
    ];

    for ((dark, edges), text, look) in looks {
        assert_eq!(
            seen(dark, edges).look(text),
            look,
            "{dark} dark, {edges} busy"
        );
    }
}

#[test]
fn a_pixel_is_dark_under_forty_and_a_step_of_sixty_is_an_edge() {
    let half = [vec![39u8; WIDTH / 2], vec![40u8; WIDTH / 2]].concat();
    let dot = |luma: u8| {
        let mut row = vec![0u8; WIDTH];
        row[80] = luma;
        frame_stats(&row).edges
    };

    assert_eq!(frame_stats(&half), seen(0.5, 0.0));
    assert_eq!(dot(59), 0.0);
    assert_eq!(dot(60), 2.0 / 159.0);
    assert_eq!(frame_stats(&[]), seen(0.0, 0.0));
}

fn tail(parts: &[(usize, FrameStats)]) -> Vec<FrameStats> {
    parts
        .iter()
        .flat_map(|&(secs, frame)| vec![frame; secs])
        .collect()
}

#[test]
fn a_film_rolls_its_credits_for_a_minute_over_most_of_what_is_left() {
    let start = |parts: &[(usize, FrameStats)]| credits_start(&tail(parts));

    assert_eq!(start(&[(60, credits())]), Some(0));
    assert_eq!(start(&[(59, credits())]), None);
    assert_eq!(start(&[(60, credits()), (40, scene())]), Some(0));
    assert_eq!(start(&[(60, credits()), (41, scene())]), None);
    assert_eq!(
        start(&[(30, credits()), (4, scene()), (30, credits())]),
        Some(0)
    );
    assert_eq!(
        start(&[(30, credits()), (5, scene()), (30, credits())]),
        None
    );
    assert_eq!(start(&[(25, black()), (60, credits())]), Some(5));
    assert_eq!(
        start(&[(5, scene()), (10, black()), (60, credits())]),
        Some(5)
    );
}

#[test]
fn an_episode_rolls_its_credits_for_as_long_as_asked() {
    let frames = tail(&[(10, scene()), (30, credits()), (10, scene())]);

    assert_eq!(last_credits_run(&frames, 30), Some((10, 40)));
    assert_eq!(last_credits_run(&frames, 31), None);
}

#[test]
fn a_file_that_would_be_read_sixteen_times_too_fast_is_not_paced() {
    assert_eq!(readrate(PACE_BYTES_PER_S / 16.0), None);
    assert_eq!(readrate(PACE_BYTES_PER_S / 8.0), Some(8.0));
    assert_eq!(readrate(PACE_BYTES_PER_S * 2.0), Some(1.0));
}
