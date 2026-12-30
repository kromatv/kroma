use crate::support::{Film, film};

const WAYS: [&str; 4] = ["hflip", "vflip", "hflip,vflip", "null"];

/// Soft pictures that share nothing, `each` seconds long, without a key picture between
/// them.
fn scenes((count, each): (usize, f64), turned: usize, told: &str) -> Film {
    let scene = |nth: usize| {
        let (hue, way) = (nth * turned, WAYS[(nth - 1) % WAYS.len()]);
        format!(
            "testsrc2=size=208x144:rate=24:duration={each},gblur=6,hue=h={hue},{way}[scene{nth}]"
        )
    };
    let made: Vec<String> = (1..=count).map(scene).collect();
    let names: String = (1..=count).map(|nth| format!("[scene{nth}]")).collect();
    let told = format!("bframes=0:scenecut=0:{told}");
    let shown = format!("{};{names}concat={count}", made.join(";"));
    film(&shown, "yuv420p10le", &told)
}

#[test]
fn new_scenes_a_film_says_nothing_of_stay_close_to_it() {
    let made = scenes((8, 0.125), 83, "ctu=32:crf=16");

    let smaller = made.smaller().expect("a film known here");

    let close = made.closeness(&smaller);
    assert!(close.iter().all(|decibels| *decibels > 41.0), "{close:.1?}");
}

#[test]
fn colors_do_not_move_from_one_new_scene_to_the_next() {
    let made = scenes((4, 0.25), 90, "ctu=64:crf=20");

    let smaller = made.smaller().expect("a film known here");

    let apart = made.colors_apart(&smaller);
    assert!(apart.iter().all(|color| color.abs() < 1.0), "{apart:.2?}");
}

#[test]
fn the_smallest_blocks_of_a_new_scene_reach_the_last_corner() {
    let noise =
        "gradients=size=208x144:rate=24:duration=0.25:nb_colors=3:seed=1,noise=alls=5:allf=t";
    let told = "bframes=0:scenecut=0:ctu=16:min-cu-size=8:max-tu-size=8:crf=20";
    let made = film(noise, "yuv420p10le", told);

    let smaller = made.smaller().expect("a film known here");

    let close = made.closeness(&smaller);
    assert!(close.iter().all(|decibels| *decibels > 18.0), "{close:.1?}");
}
