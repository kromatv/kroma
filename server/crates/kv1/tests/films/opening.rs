//! The first seconds of a film in smaller pieces, held against the film itself.

use crate::support::{Made, PICTURE, SOUND, film, is_the_same, packets, showing};
use kv1::{Opening, Showing, Wanted};

const KEPT: (Wanted, f64) = (Wanted::Kept, 0.0);
// The sound of a longer piece ends where the film has its next key.
const A_FEW_BLOCKS: f64 = 0.1;

fn heard((made, showing): (&Made, &Showing), piece: &[u8]) -> Vec<f64> {
    let at = made.dir.path().join("alone.mp4");
    std::fs::write(&at, [&showing.init(), piece].concat()).expect("write the piece");
    packets(&at, SOUND)
        .into_iter()
        .map(|(time, _)| time)
        .collect()
}

fn pieces(opening: &Opening) -> Vec<Vec<u8>> {
    (0..opening.len())
        .map(|index| opening.piece(index).expect("a piece"))
        .collect()
}

fn numbered(piece: &[u8]) -> u32 {
    let at = piece
        .windows(4)
        .position(|name| name == b"mfhd")
        .expect("a header");
    let number = piece[at + 8..at + 12].try_into().expect("four bytes");
    u32::from_be_bytes(number)
}

#[test]
fn the_opening_of_a_film_is_the_film_in_smaller_pieces() {
    let made = film("film.mkv", &["-c:a", "eac3"]);
    let showing = showing(&made, KEPT);

    let opening = showing.opening(0.5, 8).expect("read");

    let lasting: f64 = opening.lasting().sum();
    let at = made.dir.path().join("opening.mp4");
    let all = [vec![showing.init()], pieces(&opening)].concat().concat();
    std::fs::write(&at, all).expect("write the opening");
    assert!((3.6..4.3).contains(&lasting), "{lasting}");
    let given = packets(&at, PICTURE);
    is_the_same(&given, &packets(&made.at, PICTURE)[..given.len()]);
}

#[test]
fn a_film_has_no_more_smaller_pieces_than_it_lasts() {
    let made = film("film.mkv", &["-c:a", "eac3"]);
    let showing = showing(&made, KEPT);

    let opening = showing.opening(1.0, 99).expect("read");

    let lasting: f64 = opening.lasting().sum();
    assert!(!opening.is_empty());
    assert!(opening.len() < 99, "{}", opening.len());
    assert!(opening.piece(opening.len()).is_none());
    assert!((lasting - 12.0).abs() < 0.1, "{lasting}");
}

#[test]
fn each_smaller_piece_holds_the_sound_of_its_own_pictures() {
    let made = film("film.mkv", &["-c:a", "eac3"]);
    let showing = showing(&made, KEPT);

    let opening = showing.opening(0.5, 8).expect("read");

    let mut begins = 0.0;
    for (piece, lasting) in pieces(&opening).iter().zip(opening.lasting()) {
        let heard = heard((&made, &showing), piece);
        let ends = begins + lasting;
        assert!((heard[0] - begins).abs() < A_FEW_BLOCKS, "{heard:?}");
        assert!(
            (heard[heard.len() - 1] - ends).abs() < A_FEW_BLOCKS,
            "{heard:?}"
        );
        begins = ends;
    }
}

#[test]
fn smaller_pieces_are_numbered_from_one() {
    let made = film("film.mkv", &["-c:a", "eac3"]);

    let opening = showing(&made, KEPT).opening(0.5, 4).expect("read");

    let numbers: Vec<u32> = pieces(&opening)
        .iter()
        .map(|piece| numbered(piece))
        .collect();
    assert_eq!(numbers, [1, 2, 3, 4]);
}

#[test]
fn an_opening_reads_no_more_of_the_film_than_it_holds() {
    let made = film("film.mkv", &["-c:a", "eac3"]);
    let showing = showing(&made, KEPT);
    let whole = std::fs::metadata(&made.at).expect("a film").len();
    let file = std::fs::File::options().write(true).open(&made.at);

    file.and_then(|file| file.set_len(whole / 2))
        .expect("cut the film");

    assert_eq!(showing.opening(0.5, 4).expect("read").len(), 4);
    assert!(showing.opening(0.5, 99).is_err());
}
