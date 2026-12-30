use std::fs::{File, OpenOptions};
use std::io::Write;
use std::path::PathBuf;
use std::process::Command;
use std::time::Duration;

use super::{Desk, Scene};
use crate::ffmpeg_gate::{self, Footprint};
use crate::ffmpeg_run::{run_aside, Broken, Terms};
use crate::{input, page_cache};

const LONGEST: Duration = Duration::from_secs(120);
const RATE: &str = "48000";
const RAW: &str = "f32le";
const BITRATE: &str = "96k";
const FRAMES_A_SECOND: usize = 48_000;
const FADE: usize = FRAMES_A_SECOND / 4;
const LAST_FADE: usize = FRAMES_A_SECOND;
const LEVEL: f32 = 0.05;
const LOUDEST_PEAK: f32 = 0.7;
const MOST_GAIN: f32 = 3.0;

type Frame = [f32; 2];

/// Writes what each of `tracks` says under `scenes` to a file of the desk, an MP4
/// with nothing but that sound. A track no decoder can read is left out.
#[tracing::instrument(level = "trace", skip_all, name = "preview::sounds")]
pub fn sounds(
    scenes: &[Scene],
    tracks: &[u32],
    desk: &Desk,
) -> Result<Vec<(u32, PathBuf)>, Broken> {
    if tracks.is_empty() {
        return Ok(Vec::new());
    }
    match (laid(scenes, tracks, desk), tracks) {
        (Err(Broken::Failed(why)), [track]) => {
            tracing::warn!(film = %desk.film.input.display(), track, why, "a sound cannot be read");
            Ok(Vec::new())
        }
        (Err(Broken::Failed(_)), several) => {
            let each = several.chunks(1).map(|one| sounds(scenes, one, desk));
            Ok(each.collect::<Result<Vec<_>, _>>()?.concat())
        }
        (done, _) => done,
    }
}

fn laid(
    scenes: &[Scene],
    tracks: &[u32],
    desk: &Desk,
) -> Result<Vec<(u32, PathBuf)>, Broken> {
    for track in tracks {
        File::create(whole(*track, desk))?;
    }
    let fades = std::iter::repeat_n(FADE, scenes.len().saturating_sub(1)).chain([LAST_FADE]);
    for (scene, out) in scenes.iter().zip(fades) {
        listen(*scene, tracks, desk)?;
        for track in tracks {
            lay(*track, (*scene, out), desk)?;
        }
    }
    let laid = tracks.iter();
    laid.map(|track| Ok((*track, written(*track, desk)?)))
        .collect()
}

fn lay(track: u32, (scene, out): (Scene, usize), desk: &Desk) -> Result<(), Broken> {
    let mut heard = frames(&std::fs::read(raw(track, desk))?, scene);
    level(&mut heard);
    fade(&mut heard, out);
    let mut whole = OpenOptions::new().append(true).open(whole(track, desk))?;
    Ok(whole.write_all(&bytes(&heard))?)
}

fn listen(scene: Scene, tracks: &[u32], desk: &Desk) -> Result<(), Broken> {
    let film = &desk.film.input;
    let mut cmd = Command::new("ffmpeg");
    cmd.args(["-y", "-v", "error", "-nostdin"])
        .args(["-ss", &format!("{:.3}", scene.start)])
        .args(["-t", &format!("{:.3}", scene.lasts)])
        .args(input::file(film));
    for track in tracks {
        cmd.args(["-map", &format!("0:a:{track}")])
            .args(["-ac", "2", "-ar", RATE, "-f", RAW])
            .arg(raw(*track, desk));
    }
    let _read = page_cache::release_while_reading(film);
    run(cmd, desk)
}

fn written(track: u32, desk: &Desk) -> Result<PathBuf, Broken> {
    let whole = whole(track, desk);
    let out = desk.scratch.join(format!("{track}.m4a"));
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

fn whole(track: u32, desk: &Desk) -> PathBuf {
    desk.scratch.join(format!("{track}.whole"))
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
    run_aside(cmd, &terms).map(drop)
}

fn frames(bytes: &[u8], scene: Scene) -> Vec<Frame> {
    let (samples, _) = bytes.as_chunks::<4>();
    let samples: Vec<f32> = samples
        .iter()
        .map(|four| f32::from_le_bytes(*four))
        .collect();
    let mut frames = samples.as_chunks().0.to_vec();
    let lasts = (scene.lasts * FRAMES_A_SECOND as f64).round() as usize;
    frames.resize(lasts, Frame::default());
    frames
}

fn bytes(frames: &[Frame]) -> Vec<u8> {
    let samples = frames.as_flattened().iter();
    samples.flat_map(|sample| sample.to_le_bytes()).collect()
}

fn level(scene: &mut [Frame]) {
    let loudness = loudness(scene);
    let peak = scene
        .iter()
        .flatten()
        .fold(0.0, |peak: f32, sample| peak.max(sample.abs()));
    let gain = (LEVEL / loudness).min(MOST_GAIN).min(LOUDEST_PEAK / peak);
    scene.iter_mut().flatten().for_each(|sample| *sample *= gain);
}

fn loudness(scene: &[Frame]) -> f32 {
    let samples = scene.as_flattened();
    let power: f32 = samples.iter().map(|sample| sample * sample).sum();
    (power / samples.len() as f32).sqrt()
}

fn fade(scene: &mut [Frame], out: usize) {
    let soften = |(at, frame): (usize, &mut Frame), over: usize| {
        let gain = (at as f32 / over as f32 * std::f32::consts::FRAC_PI_2).sin();
        frame.iter_mut().for_each(|sample| *sample *= gain);
    };
    scene.iter_mut()
        .take(FADE)
        .enumerate()
        .for_each(|frame| soften(frame, FADE));
    scene.iter_mut()
        .rev()
        .take(out)
        .enumerate()
        .for_each(|frame| soften(frame, out));
}

#[cfg(test)]
mod tests {
    use super::*;

    const FRAMES: usize = 3 * FRAMES_A_SECOND;

    fn loud(at: f32) -> Vec<Frame> {
        vec![[at, -at]; FRAMES]
    }

    #[test]
    fn a_quiet_scene_and_a_loud_one_are_brought_to_the_same_level() {
        let levels = [0.04, 0.5].map(|at| {
            let mut scene = loud(at);
            level(&mut scene);
            loudness(&scene)
        });

        assert!(
            levels.iter().all(|level| (level - LEVEL).abs() < 0.001),
            "{levels:?}"
        );
    }

    #[test]
    fn a_scene_that_is_nearly_silent_stays_so_and_a_silent_one_is_left_alone() {
        let mut faint = loud(0.001);
        let mut silent = loud(0.0);

        level(&mut faint);
        level(&mut silent);

        assert!(loudness(&faint) < 0.0031);
        assert_eq!(silent, loud(0.0));
    }

    #[test]
    fn a_bang_in_a_quiet_scene_keeps_it_from_being_raised_too_far() {
        let mut scene = loud(0.02);
        scene[1000] = [0.35, 0.0];

        level(&mut scene);

        assert!((scene[1000][0] - LOUDEST_PEAK).abs() < 0.001);
    }

    #[test]
    fn a_scene_comes_in_and_goes_out_softly_and_is_whole_in_between() {
        let mut scene = loud(0.5);

        fade(&mut scene, LAST_FADE);

        let heard =
            [0, FADE, FRAMES - LAST_FADE - 1, FRAMES - 1].map(|at| scene[at][0]);
        assert_eq!(heard, [0.0, 0.5, 0.5, 0.0]);
        assert!(scene[FADE / 2][0] > 0.3 && scene[FADE / 2][0] < 0.4);
    }

    #[test]
    fn a_scene_whose_sound_stops_early_is_silent_until_its_end() {
        let bytes: Vec<u8> = [0.5_f32, -0.5]
            .iter()
            .flat_map(|sample| sample.to_le_bytes())
            .collect();

        let scene = Scene {
            start: 0.0,
            lasts: 3.0,
        };
        let frames = frames(&bytes, scene);

        assert_eq!(
            (frames.len(), frames[0], frames[1]),
            (FRAMES, [0.5, -0.5], [0.0; 2])
        );
    }
}
