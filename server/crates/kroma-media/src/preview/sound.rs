use std::path::PathBuf;
use std::process::Command;
use std::time::Duration;

use super::{Desk, SHOT};
use crate::ffmpeg_gate::{self, Footprint};
use crate::ffmpeg_run::{run_timed, Broken, Terms};
use crate::{input, page_cache};

const LONGEST: Duration = Duration::from_secs(120);
const RATE: &str = "48000";
const RAW: &str = "f32le";
const BITRATE: &str = "96k";
const FRAMES_A_SECOND: usize = 48_000;
const FRAMES_A_SHOT: usize = SHOT.as_secs() as usize * FRAMES_A_SECOND;
const FADE: usize = FRAMES_A_SECOND / 4;
const LAST_FADE: usize = FRAMES_A_SECOND;
const LEVEL: f32 = 0.05;
const LOUDEST_PEAK: f32 = 0.7;
const MOST_GAIN: f32 = 3.0;

type Frame = [f32; 2];

/// Writes what each of `tracks` says under the shots starting at `starts` to a
/// file of the desk, an MP4 with nothing but that sound. A track no decoder can
/// read is left out.
#[tracing::instrument(level = "trace", skip_all, name = "preview::sounds")]
pub fn sounds(
    starts: &[f64],
    tracks: &[u32],
    desk: &Desk,
) -> Result<Vec<(u32, PathBuf)>, Broken> {
    if tracks.is_empty() {
        return Ok(Vec::new());
    }
    match (laid(starts, tracks, desk), tracks) {
        (Err(Broken::Failed(why)), [track]) => {
            tracing::warn!(film = %desk.film.input.display(), track, why, "a sound cannot be read");
            Ok(Vec::new())
        }
        (Err(Broken::Failed(_)), several) => {
            let each = several.chunks(1).map(|one| sounds(starts, one, desk));
            Ok(each.collect::<Result<Vec<_>, _>>()?.concat())
        }
        (done, _) => done,
    }
}

fn laid(starts: &[f64], tracks: &[u32], desk: &Desk) -> Result<Vec<(u32, PathBuf)>, Broken> {
    let mut whole = vec![Vec::new(); tracks.len()];
    for (index, start) in starts.iter().enumerate() {
        let ending = index + 1 == starts.len();
        for (whole, mut shot) in whole.iter_mut().zip(heard(*start, tracks, desk)?) {
            level(&mut shot);
            fade(&mut shot, if ending { LAST_FADE } else { FADE });
            whole.extend(
                shot.iter()
                    .flatten()
                    .flat_map(|sample| sample.to_le_bytes()),
            );
        }
    }
    let made = tracks.iter().zip(whole);
    made.map(|(track, sound)| Ok((*track, written(*track, &sound, desk)?)))
        .collect()
}

fn heard(start: f64, tracks: &[u32], desk: &Desk) -> Result<Vec<Vec<Frame>>, Broken> {
    let film = &desk.film.input;
    let mut cmd = Command::new("ffmpeg");
    cmd.args(["-y", "-v", "error", "-nostdin"])
        .args(["-ss", &format!("{start:.3}")])
        .args(["-t", &SHOT.as_secs().to_string()])
        .args(input::file(film));
    for track in tracks {
        cmd.args(["-map", &format!("0:a:{track}")])
            .args(["-ac", "2", "-ar", RATE, "-f", RAW])
            .arg(raw(*track, desk));
    }
    let _read = page_cache::release_while_reading(film);
    run(cmd, desk)?;
    let shots = tracks.iter().map(|track| std::fs::read(raw(*track, desk)));
    Ok(shots
        .map(|bytes| bytes.map(|bytes| frames(&bytes)))
        .collect::<Result<_, _>>()?)
}

fn written(track: u32, sound: &[u8], desk: &Desk) -> Result<PathBuf, Broken> {
    let (whole, out) = (raw(track, desk), desk.scratch.join(format!("{track}.m4a")));
    std::fs::write(&whole, sound)?;
    let mut cmd = Command::new("ffmpeg");
    cmd.args(["-y", "-v", "error", "-nostdin"])
        .args(["-ar", RATE, "-ch_layout", "stereo"])
        .args(input::file_as(Some(RAW), &whole))
        .args(["-c:a", "aac", "-b:a", BITRATE, "-f", "mp4"])
        .arg(&out);
    run(cmd, desk)?;
    std::fs::remove_file(whole)?;
    Ok(out)
}

fn raw(track: u32, desk: &Desk) -> PathBuf {
    desk.scratch.join(format!("{track}.pcm"))
}

fn run(mut cmd: Command, desk: &Desk) -> Result<(), Broken> {
    ffmpeg_gate::behind_playback(&mut cmd);
    let terms = Terms {
        within: LONGEST,
        need: Footprint::LIGHT,
        stop: desk.stop,
    };
    run_timed(cmd, &terms).map(drop)
}

fn frames(bytes: &[u8]) -> Vec<Frame> {
    let (samples, _) = bytes.as_chunks::<4>();
    let samples: Vec<f32> = samples
        .iter()
        .map(|four| f32::from_le_bytes(*four))
        .collect();
    let mut frames = samples.as_chunks().0.to_vec();
    frames.resize(FRAMES_A_SHOT, Frame::default());
    frames
}

fn level(shot: &mut [Frame]) {
    let loudness = loudness(shot);
    let peak = shot
        .iter()
        .flatten()
        .fold(0.0, |peak: f32, sample| peak.max(sample.abs()));
    let gain = (LEVEL / loudness).min(MOST_GAIN).min(LOUDEST_PEAK / peak);
    if gain.is_finite() {
        shot.iter_mut().flatten().for_each(|sample| *sample *= gain);
    }
}

fn loudness(shot: &[Frame]) -> f32 {
    let samples = shot.as_flattened();
    let power: f32 = samples.iter().map(|sample| sample * sample).sum();
    (power / samples.len() as f32).sqrt()
}

fn fade(shot: &mut [Frame], out: usize) {
    let soften = |(at, frame): (usize, &mut Frame), over: usize| {
        let gain = (at as f32 / over as f32 * std::f32::consts::FRAC_PI_2).sin();
        frame.iter_mut().for_each(|sample| *sample *= gain);
    };
    shot.iter_mut()
        .take(FADE)
        .enumerate()
        .for_each(|frame| soften(frame, FADE));
    shot.iter_mut()
        .rev()
        .take(out)
        .enumerate()
        .for_each(|frame| soften(frame, out));
}

#[cfg(test)]
mod tests {
    use super::*;

    fn loud(at: f32) -> Vec<Frame> {
        vec![[at, -at]; FRAMES_A_SHOT]
    }

    #[test]
    fn a_quiet_shot_and_a_loud_one_are_brought_to_the_same_level() {
        let levels = [0.04, 0.5].map(|at| {
            let mut shot = loud(at);
            level(&mut shot);
            loudness(&shot)
        });

        assert!(
            levels.iter().all(|level| (level - LEVEL).abs() < 0.001),
            "{levels:?}"
        );
    }

    #[test]
    fn a_shot_that_is_nearly_silent_stays_so_and_a_silent_one_is_left_alone() {
        let mut faint = loud(0.001);
        let mut silent = loud(0.0);

        level(&mut faint);
        level(&mut silent);

        assert!(loudness(&faint) < 0.0031);
        assert_eq!(silent, loud(0.0));
    }

    #[test]
    fn a_bang_in_a_quiet_shot_keeps_it_from_being_raised_too_far() {
        let mut shot = loud(0.02);
        shot[1000] = [0.35, 0.0];

        level(&mut shot);

        assert!((shot[1000][0] - LOUDEST_PEAK).abs() < 0.001);
    }

    #[test]
    fn a_shot_comes_in_and_goes_out_softly_and_is_whole_in_between() {
        let mut shot = loud(0.5);

        fade(&mut shot, LAST_FADE);

        let heard =
            [0, FADE, FRAMES_A_SHOT - LAST_FADE - 1, FRAMES_A_SHOT - 1].map(|at| shot[at][0]);
        assert_eq!(heard, [0.0, 0.5, 0.5, 0.0]);
        assert!(shot[FADE / 2][0] > 0.3 && shot[FADE / 2][0] < 0.4);
    }

    #[test]
    fn a_shot_whose_sound_stops_early_is_silent_until_its_end() {
        let bytes: Vec<u8> = [0.5_f32, -0.5]
            .iter()
            .flat_map(|sample| sample.to_le_bytes())
            .collect();

        let frames = frames(&bytes);

        assert_eq!(
            (frames.len(), frames[0], frames[1]),
            (FRAMES_A_SHOT, [0.5, -0.5], [0.0; 2])
        );
    }
}
