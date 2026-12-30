use std::path::Path;
use std::process::Command;
use std::time::Duration;

use super::score::{score, Picture};
use super::{Desk, Sheet, SCENES};
use crate::ffmpeg_gate::{self, Footprint};
use crate::ffmpeg_run::{run_aside, Broken, Terms};
use crate::input;
use crate::storyboard::{Plan, TILE_H, TILE_W};

const FIRST: f64 = 0.08;
const LAST: f64 = 0.60;
const TRIED_PER_SCENE: usize = 4;
const LONGEST: Duration = Duration::from_secs(120);
const CHANNELS: usize = 3;
const WIDTH: usize = TILE_W as usize;
const HEIGHT: usize = TILE_H as usize;

/// The seconds worth looking around for each scene, the best first. The film is
/// cut in as many stretches as there are scenes, so they show different parts of
/// it, and its last part is left out: a preview gives no ending away.
pub(super) fn best(sheet: &Sheet, desk: &Desk) -> Result<Vec<Vec<f64>>, Broken> {
    let pixels = pixels(sheet.image, desk)?;
    let expected = (sheet.plan.cols * sheet.plan.rows) as usize * WIDTH * HEIGHT * CHANNELS;
    if pixels.len() < expected {
        return Err(Broken::Failed(
            "the scrub-bar sheet is not the size it says".to_owned(),
        ));
    }
    let shown = shown(sheet.plan);
    let scored: Vec<(f64, f32)> = shown
        .map(|index| {
            let worth = score(&tile(&pixels, sheet.plan, index));
            (f64::from(sheet.plan.at(index)), worth)
        })
        .collect();
    Ok(best_of_each(&scored))
}

/// The middle of each stretch, for a film with no sheet.
pub(super) fn evenly(film: Duration) -> Vec<f64> {
    let stretch = (LAST - FIRST) / SCENES as f64;
    let middle = |scene: usize| FIRST + stretch * (scene as f64 + 0.5);
    (0..SCENES).map(|scene| film.as_secs_f64() * middle(scene)).collect()
}

fn shown(plan: Plan) -> impl Iterator<Item = u32> {
    let within = f64::from(plan.count) * FIRST..=f64::from(plan.count) * LAST;
    (0..plan.count).filter(move |index| within.contains(&f64::from(*index)))
}

fn best_of_each(scored: &[(f64, f32)]) -> Vec<Vec<f64>> {
    let size = scored.len().div_ceil(SCENES).max(1);
    scored
        .chunks(size)
        .map(|stretch| {
            let mut best = stretch.to_vec();
            best.sort_by(|(_, a), (_, b)| b.total_cmp(a));
            best.into_iter()
                .take(TRIED_PER_SCENE)
                .map(|(at, _)| at)
                .collect()
        })
        .collect()
}

fn tile(pixels: &[u8], plan: Plan, index: u32) -> Picture {
    let (left, top) = ((index % plan.cols) as usize, (index / plan.cols) as usize);
    let line = plan.cols as usize * WIDTH * CHANNELS;
    (0..HEIGHT)
        .map(|row| {
            let from = (top * HEIGHT + row) * line + left * WIDTH * CHANNELS;
            pixels[from..from + WIDTH * CHANNELS]
                .as_chunks::<CHANNELS>()
                .0
                .iter()
                .map(|pixel| pixel.map(f32::from))
                .collect()
        })
        .collect()
}

fn pixels(sheet: &Path, desk: &Desk) -> Result<Vec<u8>, Broken> {
    let raw = desk.scratch.join("sheet.rgb");
    let mut cmd = Command::new("ffmpeg");
    cmd.args(["-y", "-v", "error", "-nostdin"])
        .args(input::file(sheet))
        .args(["-frames:v", "1", "-pix_fmt", "rgb24", "-f", "rawvideo"])
        .arg(&raw);
    ffmpeg_gate::behind_playback(&mut cmd);
    let terms = Terms {
        within: LONGEST,
        need: Footprint::LIGHT,
        stop: desk.stop,
    };
    run_aside(cmd, &terms)?;
    let pixels = std::fs::read(&raw)?;
    let _ = std::fs::remove_file(raw);
    Ok(pixels)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_scenes_come_from_between_the_opening_and_the_last_part_of_the_film() {
        let plan = Plan::for_duration(7200.0);

        let shown: Vec<u32> = shown(plan).collect();

        assert_eq!([shown[0], shown[shown.len() - 1]], [20, 144]);
    }

    #[test]
    fn a_film_with_no_sheet_is_shown_at_the_middle_of_each_stretch() {
        let shown = evenly(Duration::from_secs(1000));

        let expected = [145.0, 275.0, 405.0, 535.0];
        assert!(shown.iter().zip(expected).all(|(at, due)| (at - due).abs() < 0.001));
    }

    #[test]
    fn each_stretch_of_the_film_offers_its_best_moments_first() {
        let scored: Vec<(f64, f32)> = (0..8)
            .map(|index| (f64::from(index), if index % 2 == 0 { 0.5 } else { 2.0 }))
            .collect();

        let offered = best_of_each(&scored);

        assert_eq!(
            offered,
            [[1.0, 0.0], [3.0, 2.0], [5.0, 4.0], [7.0, 6.0]]
        );
    }

    #[test]
    fn a_long_stretch_offers_four_moments_and_no_more() {
        let scored: Vec<(f64, f32)> = (0..100).map(|index| (f64::from(index), 1.0)).collect();

        let offered = best_of_each(&scored);

        assert_eq!(offered.iter().map(Vec::len).collect::<Vec<_>>(), [4; 4]);
        assert!(best_of_each(&[]).is_empty());
    }

    #[test]
    fn a_tile_is_read_from_its_own_place_in_the_sheet() {
        let plan = Plan {
            interval: 2,
            cols: 2,
            rows: 2,
            count: 4,
        };
        let line = 2 * WIDTH * CHANNELS;
        let pixels: Vec<u8> = (0..2 * HEIGHT * line)
            .map(|at| {
                let (row, column) = (at / line / HEIGHT, at % line / (WIDTH * CHANNELS));
                (row * 2 + column) as u8
            })
            .collect();

        let drawn = [0, 1, 2, 3].map(|index| tile(&pixels, plan, index));

        for (index, picture) in drawn.iter().enumerate() {
            assert_eq!((picture.len(), picture[0].len()), (HEIGHT, WIDTH));
            assert!(picture
                .iter()
                .flatten()
                .all(|pixel| *pixel == [index as f32; 3]));
        }
    }
}
