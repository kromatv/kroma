use super::super::Matroska;
use super::super::testing::{block, cluster, element, opened as begun, value};
use super::super::tests::{Film, PICTURE, SOUND, film, held, info, opened, read, tracks};
use crate::index::Index;
use crate::source::Chosen;
use crate::track::{Key, Track};

const CLUSTER: [u8; 4] = [0x1F, 0x43, 0xB6, 0x75];
const NO_LENGTH: [u8; 8] = [1, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF];

fn without_index(film: &Film) -> Matroska {
    opened(&[&film.before[..], &film.clusters.concat()].concat())
}

fn surveyed(film: &Matroska) -> Index {
    let index = film.survey(&film.tracks()[0], &mut || true);
    index.expect("read it").expect("not stopped")
}

fn times(index: &Index) -> Vec<i64> {
    index.keys().iter().map(|key| key.time).collect()
}

fn picture(after: i16, is_key: bool, frame: &[u8]) -> Vec<u8> {
    block((PICTURE, after), is_key, frame)
}

// A cluster that leaves open where it ends, as one written while it is watched.
fn left_open(cluster: &[u8]) -> Vec<u8> {
    const LENGTH: usize = 8;
    let inside = &cluster[CLUSTER.len() + LENGTH..];
    [&CLUSTER[..], &NO_LENGTH, inside].concat()
}

#[test]
fn a_film_is_taken_up_where_going_through_it_found_a_picture() {
    let mut film = without_index(&film());

    let index = surveyed(&film);
    film.go_by(&index);

    assert_eq!(times(&index), [0, 2000, 4000]);
    assert_eq!(
        read(&film, Some(1), Some(2)),
        held(&[(2000, b"p2"), (2012, b"s2")])
    );
}

#[test]
fn a_film_ends_after_its_last_picture() {
    let mut film = film();
    film.clusters[2] = cluster(4000, &[picture(0, true, b"p3"), picture(900, false, b"p4")]);
    film.clusters
        .push(cluster(6000, &[block((SOUND, 0), true, b"s4")]));

    let lasting = surveyed(&without_index(&film)).lasting();

    assert_eq!(lasting, 4901);
}

#[test]
fn a_film_that_ends_a_little_before_its_file_says_is_not_made_shorter() {
    let mut film = without_index(&film());

    film.go_by(&Index::new(vec![Key { time: 0, place: 0 }], 90));

    assert_eq!((film.keys().len(), film.lasting()), (1, 4040));
}

#[test]
fn a_film_cut_long_before_the_end_its_file_tells_of_has_no_index() {
    let mut cut = film();
    cut.before = [info(9900.0), tracks()].concat();
    let mut cut = without_index(&cut);

    let index = surveyed(&cut);
    cut.go_by(&index);

    assert_eq!((index.keys().len(), cut.keys().len()), (3, 0));
}

#[test]
fn a_picture_is_found_further_into_a_cluster_that_begins_with_another() {
    let mut film = film();
    let large = vec![7; 300 << 10];
    let later = [
        picture(0, false, &large),
        picture(40, false, b"p3"),
        picture(80, true, b"p4"),
    ];
    film.clusters[2] = cluster(4000, &later);

    let index = surveyed(&without_index(&film));

    assert_eq!(times(&index), [0, 2000, 4080]);
}

#[test]
fn clusters_that_leave_their_end_open_are_gone_through_whole() {
    let mut film = film();
    film.clusters[1] = cluster(2000, &[picture(0, true, b"p2"), picture(500, true, b"p3")]);
    film.clusters = film.clusters.iter().map(|one| left_open(one)).collect();
    let mut film = without_index(&film);

    let index = surveyed(&film);
    film.go_by(&index);

    assert_eq!(times(&index), [0, 2000, 2500, 4000]);
    assert_eq!(read(&film, Some(2), Some(3)), held(&[(2500, b"p3")]));
}

#[test]
fn a_picture_whose_group_names_another_is_no_place_to_begin() {
    let group = |after, more: &[u8]| {
        let block = element(0xA1, &[&begun(PICTURE, after, 0), &[7; 5000]]);
        element(0xA0, &[&block, more])
    };
    let mut film = film();
    let leaning = group(0, &[value(0x9B, 40), value(0xFB, 1)].concat());
    film.clusters[1] = cluster(2000, &[leaning, group(40, &value(0x9B, 40))]);

    let index = surveyed(&without_index(&film));

    assert_eq!(times(&index), [0, 2040, 4000]);
}

#[test]
fn going_through_a_film_stops_when_it_is_told_to() {
    let film = without_index(&film());
    let mut left = 2;

    let stopped = film.survey(&film.tracks()[0], &mut || {
        left -= 1;
        left > 0
    });

    assert_eq!(stopped.expect("read it"), None);
}

#[test]
fn the_pictures_shown_before_the_one_they_come_after_tell_how_much_sooner() {
    let mut film = film();
    film.clusters[1] = cluster(
        2000,
        &[
            picture(0, true, b"p2"),
            picture(-80, false, b"p3"),
            block((SOUND, -200), true, b"s2"),
            picture(-40, false, b"p4"),
            picture(40, false, b"p5"),
            picture(-120, false, b"p6"),
        ],
    );
    let film = without_index(&film);
    let index = surveyed(&film);
    let sooner = |key| film.leading(key, &film.tracks()[0]).expect("read it");
    let nowhere = Key {
        time: 9000,
        ..index.keys()[2]
    };

    let told: Vec<i64> = index
        .keys()
        .iter()
        .copied()
        .chain([nowhere])
        .map(sooner)
        .collect();

    assert_eq!(told, [0, 80, 0, 0]);
}

// When the sound that comes after each key is first heard, in a file that has it `late`.
fn first_heard(film: &Film, late: i64) -> Vec<Option<i64>> {
    let film = without_index(film);
    let sound = Track {
        late,
        ..film.tracks()[1].clone()
    };
    let chosen = Chosen {
        picture: &film.tracks()[0],
        sounds: vec![&sound],
    };
    let keys = surveyed(&film);
    let heard = keys.keys().iter();
    heard
        .flat_map(|key| film.heard_from(*key, &chosen).expect("read it"))
        .collect()
}

#[test]
fn the_sound_given_with_a_picture_is_the_one_its_file_has_after_it() {
    assert_eq!(first_heard(&film(), 0), [Some(10), Some(2012), Some(4008)]);
    assert_eq!(first_heard(&film(), 5), [Some(5), Some(2007), Some(4003)]);
}

#[test]
fn sound_more_than_a_second_after_a_picture_is_not_looked_for() {
    let heard_after = |last: i16| {
        let mut film = film();
        let sound = block((SOUND, 1002), true, b"s2");
        let pictures = [picture(0, true, b"p2"), picture(last, false, b"p3")];
        film.clusters[1] = cluster(2000, &[&pictures[..], &[sound]].concat());
        first_heard(&film, 0)[1]
    };

    assert_eq!(heard_after(1000), Some(3002));
    assert_eq!(heard_after(1001), None);
}
