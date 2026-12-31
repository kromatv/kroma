use super::cuts::{Cutter, Edges, LONGEST_SCENE};
use super::score::{mean, score, Picture};
use super::window::{Window, PIXELS, RATE, WIDTH};
use super::{Desk, Scene};
use crate::ffmpeg_run::Broken;

const BEFORE: f64 = 5.0;
const CLEAR_OF_A_CUT: f64 = 1.5;
const LIVELY: f32 = 6.0;
const EMPTY: f32 = 0.2;
const MOST_EMPTY: usize = 1;
const WELL_LIT: f32 = 0.6;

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
/// nothing to see. It opens and ends in a pause, and on the film's own cuts, where
/// there is one near.
pub(super) fn near(at: f64, desk: &Desk) -> Result<Option<Found>, Broken> {
    let from = (at - BEFORE).max(0.0);
    let best = best(&Window::read(from, desk)?);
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

fn best(window: &Window) -> Option<(Edges, f32)> {
    let (pictures, _) = window.pictures.as_chunks::<PIXELS>();
    let moved = moved(pictures);
    let cutter = Cutter::new(&moved, &window.levels);
    let scenes = cutter.scenes().into_iter().filter_map(|scene| {
        let (opens, ends) = scene;
        let steps = moved[opens..ends - 1].iter();
        let life = mean(steps.map(|step| step.min(LIVELY))) / LIVELY;
        let shown = shown(&pictures[opens..ends])?;
        Some((scene, shown, shown + life + cutter.worth(scene)))
    });
    scenes
        .reduce(|best, next| if next.2 > best.2 { next } else { best })
        .map(|(scene, shown, _)| (scene, shown))
}

fn shown(scene: &[[u8; PIXELS]]) -> Option<f32> {
    let each_second = scene.iter().skip(RATE / 2).step_by(RATE);
    let shown: Vec<f32> = each_second.map(|picture| score(&grey(picture))).collect();
    let empty = shown.iter().filter(|shown| **shown < EMPTY).count();
    let opens_on_something = shown.first().is_some_and(|first| *first >= EMPTY);
    (opens_on_something && empty <= MOST_EMPTY).then(|| mean(shown.into_iter()))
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

#[cfg(test)]
mod tests {
    use super::super::levels::Levels;
    use super::*;

    const DULL: u8 = 4;
    const FAIR: u8 = 60;
    const BRIGHT: u8 = 90;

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

    fn unheard(pictures: Vec<u8>) -> Window {
        Window {
            pictures,
            levels: Levels::of(&[]),
        }
    }

    fn taken(pictures: Vec<u8>) -> Option<Edges> {
        best(&unheard(pictures)).map(|(scene, _)| scene)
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

        assert_eq!(taken(dull_first.concat()), Some((46, 184)));
        assert_eq!(taken(bright_first.concat()), Some((0, 131)));
    }

    #[test]
    fn of_two_that_show_as_much_the_one_that_moves_is_taken() {
        let still_then_moving = [shot(45, FAIR, 0), vec![0; PIXELS], shot(180, FAIR, 1)];

        assert_eq!(taken(still_then_moving.concat()), Some((46, 184)));
    }

    #[test]
    fn a_scene_may_go_black_for_a_second_and_no_longer() {
        let black_for = |count| {
            let black = vec![0; count * PIXELS];
            taken([shot(70, FAIR, 0), black, shot(170 - count, FAIR, 0)].concat())
        };

        assert_eq!(black_for(12).map(|(opens, _)| opens), Some(0));
        assert!(black_for(60).is_none());
    }

    #[test]
    fn a_scene_never_opens_on_a_black_picture() {
        let from_black = [vec![0; 12 * PIXELS], shot(180, BRIGHT, 0)].concat();

        assert_eq!(taken(from_black), Some((12, 150)));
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
        assert_eq!(taken(shot(200, DULL, 1)), None);
        assert_eq!(taken(Vec::new()), None);
    }
}
