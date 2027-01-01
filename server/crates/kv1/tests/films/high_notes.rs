//! Films whose AAC tells its high notes apart, which a file may count or not.

use crate::support::{
    Made, SOUND, film_in_he_aac, film_in_late_he_aac, heard_by_ffmpeg, is_the_same, packets,
    showing, written,
};
use kv1::{Form, Showing, Wanted};

const FILMS: [&str; 2] = ["film.mkv", "film.mp4"];

// How alike the two are at each moment, 1 where one is the other, louder or not.
fn alike(one: &[i16], other: &[i16]) -> Vec<f64> {
    const MOMENT: usize = 9600;
    let product = |one: &[i16], other: &[i16]| -> f64 {
        let each = one.iter().zip(other);
        each.map(|(one, other)| f64::from(*one) * f64::from(*other))
            .sum()
    };
    let [one, other] = [one, other].map(|sound| sound.as_chunks::<MOMENT>().0);
    let moments = one.iter().zip(other);
    moments
        .map(|(one, other)| {
            product(one, other) / (product(one, one) * product(other, other)).sqrt()
        })
        .collect()
}

#[test]
fn sound_that_is_kept_lasts_as_long_as_in_the_film() {
    for name in FILMS {
        let made = film_in_he_aac(name);

        let given = written(&made, &showing(&made, (Wanted::Kept, 0.0)));

        is_the_same(&packets(&given, SOUND), &packets(&made.at, SOUND));
    }
}

// All pieces of `showing`, the last one asked for first, in one file.
fn from_the_end(made: &Made, showing: &Showing) -> std::path::PathBuf {
    let at = made.dir.path().join("from-the-end.mp4");
    let mut pieces: Vec<_> = (0..showing.len())
        .rev()
        .map(|index| showing.piece(index).expect("read").expect("a piece"))
        .collect();
    pieces.push(showing.init());
    pieces.reverse();
    std::fs::write(&at, pieces.concat()).expect("write the pieces");
    at
}

#[test]
fn sound_that_is_made_anew_is_heard_when_it_was() {
    for name in FILMS {
        let made = film_in_he_aac(name);
        let theirs = heard_by_ffmpeg(&made.at);
        let showing = showing(&made, (Form::Stereo.into(), 0.0));

        let once = heard_by_ffmpeg(&written(&made, &showing));
        let again = heard_by_ffmpeg(&from_the_end(&made, &showing));

        for ours in [once, again] {
            let alike = alike(&ours, &theirs);
            assert!(ours.len().abs_diff(theirs.len()) <= 4 * 1024, "{name}");
            assert!(alike.iter().all(|alike| *alike > 0.99), "{name} {alike:?}");
        }
    }
}

#[test]
fn sound_that_tells_its_high_notes_late_is_made_anew_all_the_same() {
    const UNTOLD: usize = 39 * 2048 * 2;
    for name in FILMS {
        let made = film_in_late_he_aac(name);
        let theirs = heard_by_ffmpeg(&made.at);

        let ours = heard_by_ffmpeg(&written(&made, &showing(&made, (Form::Stereo.into(), 0.0))));

        let alike = alike(&ours[UNTOLD..], &theirs[UNTOLD..]);
        assert!(ours.len().abs_diff(theirs.len()) <= 4 * 1024, "{name}");
        assert!(alike.iter().all(|alike| *alike > 0.99), "{name} {alike:?}");
    }
}
