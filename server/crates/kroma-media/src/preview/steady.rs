use std::process::Command;
use std::time::Duration;

use super::score::{mean, score, Picture};
use super::{Desk, SHOT};
use crate::ffmpeg_gate::{self, Footprint};
use crate::ffmpeg_run::{run_timed, Broken, Terms};
use crate::{input, page_cache};

const RATE: usize = 12;
const WIDTH: usize = 96;
const HEIGHT: usize = 54;
const PIXELS: usize = WIDTH * HEIGHT;
const BEFORE: f64 = 4.0;
const WINDOW: &str = "9";
const MARGIN: usize = 3;
const JUMP: f32 = 18.0;
const JUMP_OVER_USUAL: f32 = 3.0;
const LIVELY: f32 = 6.0;
const PLAIN: f32 = 0.6;
const LONGEST: Duration = Duration::from_secs(120);

/// The start of the shot of the film around `at` with the most to show, of those
/// that last the whole of a preview's shot without a cut, if one is worth it.
pub(super) fn near(at: f64, desk: &Desk) -> Result<Option<f64>, Broken> {
    let from = (at - BEFORE).max(0.0);
    let best = best(&frames(from, desk)?);
    Ok(best.map(|frame| from + (frame as f64 + 1.5) / RATE as f64))
}

fn frames(from: f64, desk: &Desk) -> Result<Vec<u8>, Broken> {
    let raw = desk.scratch.join("window.gray");
    let mut cmd = Command::new("ffmpeg");
    cmd.args(["-y", "-v", "error", "-nostdin"])
        .args(["-ss", &format!("{from:.3}"), "-t", WINDOW])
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
    run_timed(cmd, &terms)?;
    let frames = std::fs::read(&raw)?;
    let _ = std::fs::remove_file(raw);
    Ok(frames)
}

fn best(frames: &[u8]) -> Option<usize> {
    let (pictures, _) = frames.as_chunks::<PIXELS>();
    let moved = moved(pictures);
    uncut(&moved)
        .into_iter()
        .map(|(from, to)| {
            let life = mean(moved[from..to - 1].iter().copied()).min(LIVELY) / LIVELY;
            let shown = score(&grey(&pictures[from.midpoint(to)]));
            (from, shown, shown + life)
        })
        .filter(|(_, shown, _)| *shown >= PLAIN)
        .reduce(|best, next| if next.2 > best.2 { next } else { best })
        .map(|(from, ..)| from)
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

fn uncut(moved: &[f32]) -> Vec<(usize, usize)> {
    let needed = SHOT.as_secs() as usize * RATE + MARGIN;
    let edges = edges(moved);
    let between = edges.iter().copied().zip(edges.iter().copied().skip(1));
    between.filter(|(from, to)| to - from >= needed).collect()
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

    const DULL: u8 = 12;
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

    #[test]
    fn a_shot_too_short_for_a_preview_is_passed_over() {
        let cut_all_along = steps(&[(20, 2.0), (1, 90.0), (20, 2.0), (1, 90.0), (20, 2.0)]);

        assert!(uncut(&cut_all_along).is_empty());
        assert!(uncut(&[]).is_empty());
    }

    #[test]
    fn a_shot_starts_right_after_the_cut_that_opens_it() {
        let one_long = steps(&[(20, 2.0), (1, 90.0), (50, 2.0)]);

        assert_eq!(uncut(&one_long), [(21, 72)]);
    }

    #[test]
    fn a_shot_that_moves_fast_all_along_is_not_taken_for_a_row_of_cuts() {
        assert_eq!(uncut(&steps(&[(60, 25.0)])), [(0, 61)]);
    }

    #[test]
    fn a_shot_needs_a_quarter_of_a_second_more_than_it_shows() {
        let [short, enough] = [37, 38].map(|count| uncut(&steps(&[(count, 2.0)])));

        assert_eq!([short, enough], [vec![], vec![(0, 39)]]);
    }

    #[test]
    fn two_pictures_differ_by_what_their_pixels_do() {
        let pictures = [10, 14, 4].map(|light| [light; PIXELS]);

        assert_eq!(moved(&pictures), [4.0, 10.0]);
        assert!(moved(&pictures[..1]).is_empty());
    }

    #[test]
    fn of_two_long_enough_the_one_with_more_to_show_is_taken() {
        let dull_then_bright = [shot(45, FAIR, 0), vec![0; PIXELS], shot(45, BRIGHT, 0)];
        let bright_then_dull = [shot(45, BRIGHT, 0), vec![0; PIXELS], shot(45, FAIR, 0)];

        assert_eq!(best(&dull_then_bright.concat()), Some(46));
        assert_eq!(best(&bright_then_dull.concat()), Some(0));
    }

    #[test]
    fn of_two_that_show_as_much_the_one_that_moves_is_taken() {
        let still_then_moving = [shot(45, FAIR, 0), vec![0; PIXELS], shot(45, FAIR, 1)];

        assert_eq!(best(&still_then_moving.concat()), Some(46));
    }

    #[test]
    fn a_window_with_only_dull_pictures_offers_nothing() {
        assert_eq!(best(&shot(45, DULL, 1)), None);
        assert_eq!(best(&[]), None);
    }
}
