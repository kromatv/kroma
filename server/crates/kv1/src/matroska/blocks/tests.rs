use super::super::testing::{block, cluster, element, opened, value};
use super::*;

const PICTURE: u8 = 1;
const SOUND: u8 = 2;

fn told(bytes: &[u8]) -> Vec<(u64, i64, bool)> {
    Blocks::new(bytes)
        .map(|block| (block.track, block.time, block.is_key))
        .collect()
}

fn grouped(after: i16, leans_on: Option<u64>) -> Vec<u8> {
    let block = element(BLOCK, &[&opened(PICTURE, after, 0), b"picture"]);
    let other = leans_on
        .map(|other| value(LEANS_ON, other))
        .unwrap_or_default();
    element(BLOCK_GROUP, &[&block, &other])
}

#[test]
fn blocks_are_told_by_the_time_of_their_cluster_and_their_own() {
    let film = [
        cluster(
            1000,
            &[
                block((PICTURE, 0), true, b"a"),
                block((SOUND, -3), true, b"b"),
            ],
        ),
        cluster(3000, &[block((PICTURE, 40), false, b"c")]),
    ];

    assert_eq!(
        told(&film.concat()),
        [(1, 1000, true), (2, 997, true), (1, 3040, false)]
    );
}

#[test]
fn a_block_is_what_its_frames_are_and_nothing_of_its_head() {
    let film = cluster(0, &[block((PICTURE, 0), true, b"picture")]);

    let found = Blocks::new(&film).next().expect("a block");

    assert_eq!(&film[found.at..found.end], b"picture");
    assert_eq!(found.lacing, 0);
}

#[test]
fn a_grouped_block_stands_alone_unless_it_names_another() {
    let film = cluster(0, &[grouped(0, None), grouped(40, Some(40))]);

    assert_eq!(told(&film), [(1, 0, true), (1, 40, false)]);
}

#[test]
fn a_block_the_read_ended_in_is_told_of_with_an_end_past_it() {
    let film = cluster(0, &[block((PICTURE, 0), true, b"picture")]);
    let read = &film[..film.len() - 3];

    let found = Blocks::new(read).next().expect("a block");

    assert_eq!(found.end, film.len());
}

#[test]
fn what_is_not_a_block_is_passed_over() {
    let film = cluster(
        0,
        &[element(0xEC, &[&[0; 9]]), block((PICTURE, 0), true, b"a")],
    );

    assert_eq!(told(&film), [(1, 0, true)]);
}

#[test]
fn bytes_that_are_no_element_hold_no_blocks() {
    assert_eq!(told(&[0; 32]), []);
}
