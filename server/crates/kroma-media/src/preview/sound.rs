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
const COMING_IN: usize = FRAMES_A_SECOND / 4;
const GOING_OUT: usize = FRAMES_A_SECOND * 7 / 10;
const LAST_GOING_OUT: usize = FRAMES_A_SECOND;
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

/// A track of sound being written, and what is still heard of its last scene once the
/// next one is on screen.
struct Lane {
    track: u32,
    lingers: Vec<Frame>,
}

fn laid(
    scenes: &[Scene],
    tracks: &[u32],
    desk: &Desk,
) -> Result<Vec<(u32, PathBuf)>, Broken> {
    let mut lanes = Vec::new();
    for track in tracks {
        File::create(whole(*track, desk))?;
        lanes.push(Lane {
            track: *track,
            lingers: Vec::new(),
        });
    }
    let linger = std::iter::repeat_n(GOING_OUT, scenes.len().saturating_sub(1)).chain([0]);
    for (scene, lingers) in scenes.iter().zip(linger) {
        listen((*scene, lingers), tracks, desk)?;
        for lane in &mut lanes {
            lane.lay((*scene, lingers), desk)?;
        }
    }
    let laid = tracks.iter();
    laid.map(|track| Ok((*track, written(*track, desk)?)))
        .collect()
}

impl Lane {
    fn lay(&mut self, (scene, lingers): (Scene, usize), desk: &Desk) -> Result<(), Broken> {
        let lasts = (scene.lasts * FRAMES_A_SECOND as f64).round() as usize;
        let mut heard = frames(&std::fs::read(raw(self.track, desk))?, lasts + lingers);
        let gain = gain(&heard[..lasts]);
        heard.as_flattened_mut().iter_mut().for_each(|sample| *sample *= gain);
        let going_out = if lingers == 0 { LAST_GOING_OUT } else { lingers };
        fade(&mut heard, going_out);
        let next = heard.split_off(lasts);
        add(&mut heard, &std::mem::replace(&mut self.lingers, next));
        let mut whole = OpenOptions::new().append(true).open(whole(self.track, desk))?;
        Ok(whole.write_all(&bytes(&heard))?)
    }
}

fn listen(
    (scene, lingers): (Scene, usize),
    tracks: &[u32],
    desk: &Desk,
) -> Result<(), Broken> {
    let lasts = scene.lasts + lingers as f64 / FRAMES_A_SECOND as f64;
    let film = &desk.film.input;
    let mut cmd = Command::new("ffmpeg");
    cmd.args(["-y", "-v", "error", "-nostdin"])
        .args(["-ss", &format!("{:.3}", scene.start)])
        .args(["-t", &format!("{lasts:.3}")])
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

fn frames(bytes: &[u8], count: usize) -> Vec<Frame> {
    let (samples, _) = bytes.as_chunks::<4>();
    let samples: Vec<f32> = samples
        .iter()
        .map(|four| f32::from_le_bytes(*four))
        .collect();
    let mut frames = samples.as_chunks().0.to_vec();
    frames.resize(count, Frame::default());
    frames
}

fn bytes(frames: &[Frame]) -> Vec<u8> {
    let samples = frames.as_flattened().iter();
    samples.flat_map(|sample| sample.to_le_bytes()).collect()
}

// What brings a scene to the level of the others.
fn gain(scene: &[Frame]) -> f32 {
    let samples = scene.as_flattened().iter();
    let peak = samples.fold(0.0, |peak: f32, sample| peak.max(sample.abs()));
    (LEVEL / loudness(scene)).min(MOST_GAIN).min(LOUDEST_PEAK / peak)
}

fn loudness(scene: &[Frame]) -> f32 {
    let samples = scene.as_flattened();
    let power: f32 = samples.iter().map(|sample| sample * sample).sum();
    (power / samples.len() as f32).sqrt()
}

fn fade(scene: &mut [Frame], going_out: usize) {
    let soften = |(at, frame): (usize, &mut Frame), over: usize| {
        let gain = (at as f32 / over as f32 * std::f32::consts::FRAC_PI_2).sin();
        frame.iter_mut().for_each(|sample| *sample *= gain);
    };
    let coming = scene.iter_mut().take(COMING_IN).enumerate();
    coming.for_each(|frame| soften(frame, COMING_IN));
    let going = scene.iter_mut().rev().take(going_out).enumerate();
    going.for_each(|frame| soften(frame, going_out));
}

fn add(scene: &mut [Frame], other: &[Frame]) {
    let samples = scene.as_flattened_mut().iter_mut();
    samples.zip(other.as_flattened()).for_each(|(sample, other)| *sample += other);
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
        let levels = [0.04, 0.5].map(|at| loudness(&loud(at)) * gain(&loud(at)));

        assert!(
            levels.iter().all(|level| (level - LEVEL).abs() < 0.001),
            "{levels:?}"
        );
    }

    #[test]
    fn a_scene_that_is_nearly_silent_stays_so() {
        let gains = [0.001, 0.0].map(|at| gain(&loud(at)));

        assert_eq!(gains, [MOST_GAIN; 2]);
    }

    #[test]
    fn a_bang_in_a_quiet_scene_keeps_it_from_being_raised_too_far() {
        let mut scene = loud(0.02);
        scene[1000] = [0.35, 0.0];

        assert!((0.35 * gain(&scene) - LOUDEST_PEAK).abs() < 0.001);
    }

    #[test]
    fn a_scene_comes_in_and_goes_out_softly_and_is_whole_in_between() {
        let mut scene = loud(0.5);

        fade(&mut scene, LAST_GOING_OUT);

        let heard = [0, COMING_IN, FRAMES - LAST_GOING_OUT - 1, FRAMES - 1].map(|at| scene[at][0]);
        assert_eq!(heard, [0.0, 0.5, 0.5, 0.0]);
        assert!(scene[COMING_IN / 2][0] > 0.3 && scene[COMING_IN / 2][0] < 0.4);
    }

    #[test]
    fn what_lingers_of_a_scene_is_heard_under_the_beginning_of_the_next() {
        let mut scene = vec![[0.5, 0.25]; 3];

        add(&mut scene, &[[0.25, 0.25], [0.125, 0.0]]);

        assert_eq!(scene, [[0.75, 0.5], [0.625, 0.25], [0.5, 0.25]]);
    }

    #[test]
    fn a_scene_whose_sound_stops_early_is_silent_until_its_end() {
        let bytes: Vec<u8> = [0.5_f32, -0.5]
            .iter()
            .flat_map(|sample| sample.to_le_bytes())
            .collect();

        let frames = frames(&bytes, FRAMES);

        assert_eq!(
            (frames.len(), frames[0], frames[1]),
            (FRAMES, [0.5, -0.5], [0.0; 2])
        );
    }
}
