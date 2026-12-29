use super::*;

const REORDERED: [i64; 6] = [0, 120, 40, 80, 240, 160];
const WAIT: i64 = 80;

fn sample((index, (of, time)): (usize, (usize, i64))) -> Sample {
    Sample {
        of,
        time,
        is_key: index == 0,
        at: index,
        len: 1,
    }
}

fn piece(shown: &[i64], sounds: usize, next: Option<i64>) -> Piece {
    let pictures = shown.iter().map(|time| (PICTURE, *time));
    let sounds = (0..sounds as i64).map(|index| (PICTURE + 1, index * 32));
    let samples: Vec<Sample> = pictures.chain(sounds).enumerate().map(sample).collect();
    let mut piece = Piece::new(vec![0; samples.len()], &samples, (next, WAIT));
    piece.sounds.iter_mut().for_each(|sound| sound.step = 1536);
    piece
}

#[test]
fn no_picture_is_decoded_after_it_is_shown_nor_before_the_one_before_it() {
    let decoded = decoded(&REORDERED, (None, WAIT));

    assert!(decoded.is_sorted_by(|one, next| one < next), "{decoded:?}");
    assert!(
        decoded
            .iter()
            .zip(&REORDERED)
            .all(|(decoded, shown)| decoded <= shown)
    );
}

#[test]
fn a_piece_from_the_middle_of_the_film_is_decoded_that_much_earlier() {
    let shown = REORDERED.map(|time| time + 4000);

    let decoded = decoded(&shown, (Some(4280), WAIT));

    assert_eq!(decoded, [3920, 3960, 4000, 4040, 4080, 4160, 4200]);
}

#[test]
fn a_piece_lasts_until_the_next_one_begins() {
    let piece = piece(&REORDERED, 0, Some(200));

    assert_eq!(piece.lasting(&piece.all()), 200);
}

#[test]
fn the_last_piece_ends_a_picture_after_its_last_one() {
    let piece = piece(&REORDERED, 0, None);

    assert_eq!(piece.lasting(&piece.all()), 240 + 80);
}

#[test]
fn a_piece_is_shared_at_the_pictures_a_new_share_can_begin_with() {
    let piece = piece(&REORDERED, 10, Some(280));

    let shares = piece.shares(100, &[1000.0 / 48_000.0]);

    let pictures: Vec<_> = shares.iter().map(|share| share.pictures.clone()).collect();
    let sounds: Vec<_> = shares.iter().map(|share| share.sounds.clone()).collect();
    assert_eq!(pictures, [0..4, 4..6]);
    assert_eq!(sounds.concat(), [0..5, 5..10]);
    assert_eq!(
        shares.iter().map(|share| piece.lasting(share)).sum::<i64>(),
        280
    );
}

#[test]
fn a_piece_of_no_pictures_lasts_no_time() {
    let piece = piece(&[], 0, None);

    assert_eq!(piece.lasting(&piece.all()), 0);
}

#[test]
fn a_piece_of_one_picture_lasts_a_moment() {
    let piece = piece(&[40], 0, None);

    assert_eq!(piece.lasting(&piece.all()), 1);
}

fn placed(read: usize, places: &[(usize, usize)]) -> Piece {
    let sample = |(at, len): &(usize, usize)| Sample {
        of: PICTURE,
        time: 0,
        is_key: false,
        at: *at,
        len: *len,
    };
    let samples: Vec<Sample> = places.iter().map(sample).collect();
    Piece::new(vec![0; read], &samples, (None, WAIT))
}

#[test]
fn a_piece_leaves_room_while_no_picture_is_put_past_where_it_was_read() {
    let piece = placed(45, &[(20, 10), (35, 10)]);

    assert!(piece.leaves_room(10, 5));
    assert!(piece.leaves_room(15, 5));
    assert!(!piece.leaves_room(16, 5));
    assert!(!piece.leaves_room(12, 8));
}

#[test]
fn a_piece_leaves_no_room_for_a_picture_that_was_not_all_read() {
    let piece = placed(44, &[(20, 10), (35, 10)]);

    assert!(!piece.leaves_room(10, 5));
}

#[test]
fn a_piece_of_no_pictures_leaves_room_for_a_head_no_longer_than_it() {
    let piece = placed(10, &[]);

    assert!(piece.leaves_room(10, 0));
    assert!(!piece.leaves_room(11, 0));
}
