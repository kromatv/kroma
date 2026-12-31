use super::super::levels::{Levels, SAMPLES_A_SLOT};
use super::*;

const SPOKEN: i16 = 8000;
const PAUSE: i16 = 40;

fn steps(parts: &[(usize, f32)]) -> Vec<f32> {
    parts
        .iter()
        .flat_map(|(count, step)| vec![*step; *count])
        .collect()
}

fn heard(parts: &[(usize, i16)]) -> Levels {
    let samples = parts.iter().flat_map(|(slots, loud)| {
        (0..slots * SAMPLES_A_SLOT).map(move |at| if at % 2 == 0 { *loud } else { -loud })
    });
    Levels::of(&samples.flat_map(i16::to_le_bytes).collect::<Vec<u8>>())
}

fn scenes(steps: &[f32], levels: &Levels) -> Vec<Edges> {
    Cutter::new(steps, levels).scenes()
}

fn unheard(steps: &[f32]) -> Vec<Edges> {
    scenes(steps, &heard(&[]))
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

    assert_eq!(unheard(&steps), [(0, 137), (21, 167)]);
}

#[test]
fn a_long_shot_is_shown_for_the_usual_length() {
    assert_eq!(unheard(&steps(&[(239, 2.0)])), [(0, USUAL_SCENE)]);
}

#[test]
fn a_long_shot_is_shown_from_a_pause_to_another() {
    let spoken = heard(&[
        (30, SPOKEN),
        (6, PAUSE),
        (104, SPOKEN),
        (6, PAUSE),
        (94, SPOKEN),
    ]);

    let [(opens, ends)] = scenes(&steps(&[(239, 2.0)]), &spoken)[..] else {
        panic!("one scene for one shot");
    };

    assert!((30..=33).contains(&opens) && (141..=142).contains(&ends), "{opens} {ends}");
}

#[test]
fn a_cut_nobody_speaks_over_is_better_than_one_in_the_middle_of_a_word() {
    let cuts = steps(&[(130, 2.0), (1, 90.0), (18, 2.0), (1, 90.0), (89, 2.0)]);
    let spoken = heard(&[(145, SPOKEN), (12, PAUSE), (83, SPOKEN)]);

    assert_eq!(unheard(&cuts), [(0, 131)]);
    assert_eq!(scenes(&cuts, &spoken), [(0, 150)]);
}

#[test]
fn a_scene_never_opens_on_a_glimpse_of_a_shot() {
    let cut_after = |count| unheard(&steps(&[(count, 2.0), (1, 90.0), (200, 2.0)]));

    assert_eq!(cut_after(10), [(11, 149)]);
    assert_eq!(cut_after(11), [(0, 138), (12, 150)]);
}

#[test]
fn a_scene_never_ends_on_a_glimpse_of_a_shot() {
    let cut = steps(&[(134, 2.0), (1, 90.0), (104, 2.0)]);
    let spoken = heard(&[(136, SPOKEN), (8, PAUSE), (4, SPOKEN), (8, PAUSE), (84, SPOKEN)]);

    let [(_, ends)] = scenes(&cut, &spoken)[..] else {
        panic!("one scene, for the second shot comes too late");
    };

    assert!((149..=152).contains(&ends), "{ends}");
}

#[test]
fn a_scene_that_would_run_out_of_pictures_is_passed_over() {
    let ends = [120, SHORTEST_SCENE - 1, SHORTEST_SCENE - 2]
        .map(|count| unheard(&steps(&[(count, 2.0)])).first().map(|(_, ends)| *ends));

    assert_eq!(ends, [Some(121), Some(SHORTEST_SCENE), None]);
    assert!(unheard(&[]).is_empty());
}

#[test]
fn a_shot_that_moves_fast_all_along_is_not_taken_for_a_row_of_cuts() {
    assert_eq!(unheard(&steps(&[(200, 25.0)])), [(0, USUAL_SCENE)]);
}

#[test]
fn a_scene_is_worth_more_on_a_cut_and_more_again_in_a_pause() {
    let cuts = steps(&[(20, 2.0), (1, 90.0), (120, 2.0), (1, 90.0), (90, 2.0)]);
    let paused = heard(&[(18, SPOKEN), (8, PAUSE), (114, SPOKEN), (8, PAUSE), (84, SPOKEN)]);

    let worth = |levels: &Levels, scene| Cutter::new(&cuts, levels).worth(scene);

    assert_eq!(worth(&heard(&[]), (40, 170)), 0.0);
    assert_eq!(worth(&heard(&[]), (21, 142)), ON_A_CUT);
    assert_eq!(worth(&paused, (21, 142)), 1.0 + ON_A_CUT);
}
