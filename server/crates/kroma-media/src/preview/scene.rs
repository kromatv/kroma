use std::process::Command;
use std::time::Duration;

use super::score::{mean, score, Picture};
use super::{Desk, Scene};
use crate::ffmpeg_gate::{self, Footprint};
use crate::ffmpeg_run::{run_aside, Broken, Terms};
use crate::{input, page_cache};

const RATE: usize = 12;
const WIDTH: usize = 96;
const HEIGHT: usize = 54;
const PIXELS: usize = WIDTH * HEIGHT;
const BEFORE: f64 = 5.0;
const WINDOW: usize = LATEST + LONGEST_SCENE;
const LATEST: usize = 6 * RATE;
const SHORTEST_SCENE: usize = 9 * RATE;
const USUAL_SCENE: usize = 23 * RATE / 2;
const LONGEST_SCENE: usize = 14 * RATE;
const CLEAR_OF_A_CUT: f64 = 1.5;
const JUMP: f32 = 18.0;
const JUMP_OVER_USUAL: f32 = 3.0;
const LIVELY: f32 = 6.0;
const EMPTY: f32 = 0.2;
const MOST_EMPTY: usize = 1;
const WELL_LIT: f32 = 0.6;
const LONGEST: Duration = Duration::from_secs(120);

/// A scene and how much its pictures show, from 0 to 3.
#[derive(Clone, Copy)]
pub(super) struct Found {
    pub scene: Scene,
    shown: f32,
}

impl Found {
    pub fn is_well_lit(self) -> bool {
        self.shown >= WELL_LIT
    }

    pub fn or_better(self, other: Option<Self>) -> Self {
        other.filter(|other| other.shown > self.shown).unwrap_or(self)
    }
}

/// The scene of the film around `at` with the most to show, unless there is next to
/// nothing to see. It opens and ends on the film's own cuts where there is one near.
pub(super) fn near(at: f64, desk: &Desk) -> Result<Option<Found>, Broken> {
    let from = (at - BEFORE).max(0.0);
    let best = best(&frames(from, desk)?);
    Ok(best.map(|((opens, ends), shown)| Found {
        scene: Scene {
            start: from + (opens as f64 + CLEAR_OF_A_CUT) / RATE as f64,
            lasts: ((ends - opens) as f64 - 2.0 * CLEAR_OF_A_CUT) / RATE as f64,
        },
        shown,
    }))
}

/// Whether two scenes show different moments, with a little of the film between.
pub(super) fn apart(one: Scene, other: Scene) -> bool {
    (one.start - other.start).abs() > (LONGEST_SCENE / RATE + 1) as f64
}

fn frames(from: f64, desk: &Desk) -> Result<Vec<u8>, Broken> {
    let raw = desk.scratch.join("window.gray");
    let mut cmd = Command::new("ffmpeg");
    cmd.args(["-y", "-v", "error", "-nostdin", "-skip_frame", "noref"])
        .args(["-ss", &format!("{from:.3}")])
        .args(["-t", &(WINDOW / RATE).to_string()])
        .args(input::file(&desk.film.input))
        .args(["-map", "0:v:0", "-vf"])
        .arg(format!("fps={RATE},scale={WIDTH}:{HEIGHT}"))
        .args(["-pix_fmt", "gray", "-f", "rawvideo"])
        .arg(&raw);
    ffmpeg_gate::behind_playback(&mut cmd);
    let _read = page_cache::release_while_reading(&desk.film.input);
    let terms = Terms {
        within: LONGEST,
        need: Footprint::decoding(desk.film.video.as_ref()),
        stop: desk.stop,
    };
    run_aside(cmd, &terms)?;
    let frames = std::fs::read(&raw)?;
    let _ = std::fs::remove_file(raw);
    Ok(frames)
}

fn best(frames: &[u8]) -> Option<((usize, usize), f32)> {
    let (pictures, _) = frames.as_chunks::<PIXELS>();
    let moved = moved(pictures);
    scenes(&moved)
        .into_iter()
        .filter_map(|(opens, ends)| {
            let steps = moved[opens..ends - 1].iter();
            let life = mean(steps.map(|step| step.min(LIVELY))) / LIVELY;
            let shown = shown(&pictures[opens..ends])?;
            Some(((opens, ends), shown, shown + life))
        })
        .reduce(|best, next| if next.2 > best.2 { next } else { best })
        .map(|(scene, shown, _)| (scene, shown))
}

fn shown(scene: &[[u8; PIXELS]]) -> Option<f32> {
    let each_second = scene.iter().skip(RATE / 2).step_by(RATE);
    let shown: Vec<f32> = each_second.map(|picture| score(&grey(picture))).collect();
    let empty = shown.iter().filter(|shown| **shown < EMPTY).count();
    (empty <= MOST_EMPTY).then(|| mean(shown.into_iter()))
}

fn grey(picture: &[u8; PIXELS]) -> Picture {
    let (rows, _) = picture.as_chunks::<WIDTH>();
    rows.iter()
        .map(|row| row.iter().map(|light| [f32::from(*light); 3]).collect())
        .collect()
}

fn moved(pictures: &[[u8; PIXELS]]) -> Vec<f32> {
    let steps = pictures.windows(2);
    steps
        .map(|pair| {
            let pixels = pair[0].iter().zip(&pair[1]);
            mean(pixels.map(|(before, after)| f32::from(before.abs_diff(*after))))
        })
        .collect()
}

fn scenes(moved: &[f32]) -> Vec<(usize, usize)> {
    let edges = edges(moved);
    let shots = edges.iter().copied().zip(edges.iter().copied().skip(1));
    shots
        .filter(|(opens, next)| *opens <= LATEST && next - opens >= RATE)
        .filter_map(|(opens, _)| Some((opens, end(opens, &edges)?)))
        .collect()
}

fn end(opens: usize, edges: &[usize]) -> Option<usize> {
    let (last, cuts) = edges.split_last()?;
    let fits = opens + SHORTEST_SCENE..=opens + LONGEST_SCENE;
    let usual = opens + USUAL_SCENE;
    let on_a_cut = cuts.iter().copied().filter(|cut| fits.contains(cut));
    on_a_cut
        .min_by_key(|cut| cut.abs_diff(usual))
        .or((usual <= *last).then_some(usual))
}

fn edges(moved: &[f32]) -> Vec<usize> {
    let jump = JUMP.max(JUMP_OVER_USUAL * usual(moved));
    let cuts = moved.iter().enumerate().filter(|(_, step)| **step > jump);
    let mut edges = vec![0];
    edges.extend(cuts.map(|(index, _)| index + 1));
    edges.push(moved.len() + 1);
    edges
}

fn usual(moved: &[f32]) -> f32 {
    let mut sorted = moved.to_vec();
    sorted.sort_by(f32::total_cmp);
    sorted.get(sorted.len() / 2).copied().unwrap_or_default()
}

#[cfg(test)]
mod tests {
    use super::*;

    const DULL: u8 = 4;
    const FAIR: u8 = 60;
    const BRIGHT: u8 = 90;

    fn steps(parts: &[(usize, f32)]) -> Vec<f32> {
        parts
            .iter()
            .flat_map(|(count, step)| vec![*step; *count])
            .collect()
    }

    fn checks(contrast: u8, shift: usize) -> Vec<u8> {
        (0..PIXELS)
            .map(|at| (at % WIDTH + shift) / 8 + at / WIDTH / 8)
            .map(|square| 100 + if square % 2 == 0 { contrast } else { 0 })
            .collect()
    }

    fn shot(count: usize, contrast: u8, speed: usize) -> Vec<u8> {
        (0..count)
            .flat_map(|frame| checks(contrast, frame * speed))
            .collect()
    }

    fn taken(frames: &[u8]) -> Option<(usize, usize)> {
        best(frames).map(|(scene, _)| scene)
    }

    #[test]
    fn a_scene_opens_and_ends_on_the_cuts_nearest_to_its_usual_length() {
        let steps = steps(&[
            (20, 2.0),
            (1, 90.0),
            (115, 2.0),
            (1, 90.0),
            (29, 2.0),
            (1, 90.0),
            (70, 2.0),
        ]);

        assert_eq!(scenes(&steps), [(0, 137), (21, 167)]);
    }

    #[test]
    fn a_long_shot_is_shown_for_the_usual_length() {
        assert_eq!(scenes(&steps(&[(239, 2.0)])), [(0, USUAL_SCENE)]);
    }

    #[test]
    fn a_scene_never_opens_on_a_glimpse_of_a_shot() {
        let cut_after = |count| scenes(&steps(&[(count, 2.0), (1, 90.0), (200, 2.0)]));

        assert_eq!(cut_after(10), [(11, 149)]);
        assert_eq!(cut_after(11), [(0, 138), (12, 150)]);
    }

    #[test]
    fn a_scene_that_would_run_out_of_pictures_is_passed_over() {
        let lengths = [137, 136].map(|count| scenes(&steps(&[(count, 2.0)])).len());

        assert_eq!(lengths, [1, 0]);
        assert!(scenes(&[]).is_empty());
    }

    #[test]
    fn a_shot_that_moves_fast_all_along_is_not_taken_for_a_row_of_cuts() {
        assert_eq!(scenes(&steps(&[(200, 25.0)])), [(0, USUAL_SCENE)]);
    }

    #[test]
    fn two_scenes_show_different_moments_when_the_longest_one_fits_between() {
        let scene = |start| Scene { start, lasts: 11.0 };

        let far = [115.1, 84.9, 115.0, 100.0].map(|start| apart(scene(100.0), scene(start)));

        assert_eq!(far, [true, true, false, false]);
    }

    #[test]
    fn two_pictures_differ_by_what_their_pixels_do() {
        let pictures = [10, 14, 4].map(|light| [light; PIXELS]);

        assert_eq!(moved(&pictures), [4.0, 10.0]);
        assert!(moved(&pictures[..1]).is_empty());
    }

    #[test]
    fn of_two_scenes_the_one_with_more_to_show_is_taken() {
        let dull_first = [shot(45, FAIR, 0), vec![0; PIXELS], shot(180, BRIGHT, 0)];
        let bright_first = [shot(130, BRIGHT, 0), vec![0; PIXELS], shot(100, FAIR, 0)];

        assert_eq!(taken(&dull_first.concat()), Some((46, 184)));
        assert_eq!(taken(&bright_first.concat()), Some((0, 131)));
    }

    #[test]
    fn of_two_that_show_as_much_the_one_that_moves_is_taken() {
        let still_then_moving = [shot(45, FAIR, 0), vec![0; PIXELS], shot(180, FAIR, 1)];

        assert_eq!(taken(&still_then_moving.concat()), Some((46, 184)));
    }

    #[test]
    fn a_scene_may_go_black_for_a_second_and_no_longer() {
        let black_for = |count| {
            let black = vec![0; count * PIXELS];
            best(&[shot(70, FAIR, 0), black, shot(170 - count, FAIR, 0)].concat())
        };

        assert_eq!(black_for(12).map(|(scene, _)| scene.0), Some(0));
        assert!(black_for(60).is_none());
    }

    #[test]
    fn a_dim_scene_is_kept_only_until_a_better_one_is_found() {
        let found = |shown| Found {
            scene: Scene {
                start: 0.0,
                lasts: 11.0,
            },
            shown,
        };

        let best = [Some(found(0.4)), Some(found(0.2)), None]
            .map(|other| found(0.3).or_better(other).shown);

        assert_eq!(best, [0.4, 0.3, 0.3]);
        assert_eq!([0.5, 0.6].map(|shown| found(shown).is_well_lit()), [false, true]);
    }

    #[test]
    fn a_window_with_next_to_nothing_to_see_offers_nothing() {
        assert_eq!(best(&shot(200, DULL, 1)), None);
        assert_eq!(best(&[]), None);
    }
}
