use super::*;

const BLOCK: u64 = 64 << 10;

fn lanes(of: usize, block: u64) -> Vec<Lane> {
    (0..of).map(|nth| Lane::new((nth, of), block).unwrap()).collect()
}

#[test]
fn the_lanes_of_a_download_carry_each_of_its_bytes_once() {
    for (of, block, bytes) in [
        (4, BLOCK, 10 * BLOCK + 17),
        (3, BLOCK, 3 * BLOCK),
        (4, BLOCK, 1),
        (1, BLOCK, 5 * BLOCK),
        (4, 3 * BLOCK, 12 * BLOCK - 1),
        (8, BLOCK, 0),
    ] {
        let mut places: Vec<_> =
            lanes(of, block).into_iter().flat_map(|lane| lane.places(0..lane.share(bytes))).collect();
        places.sort_by_key(|place| place.start);

        let ends = places.iter().fold(0, |end, place| {
            assert_eq!(place.start, end, "{of} lanes of {block} for {bytes}");
            place.end
        });

        assert_eq!(ends, bytes, "{of} lanes of {block}");
    }
}

#[test]
fn a_lane_goes_on_from_any_of_its_bytes() {
    let second = Lane::new((1, 4), BLOCK).unwrap();

    let places: Vec<_> = second.places(BLOCK - 10..2 * BLOCK + 5).collect();

    assert_eq!(
        places,
        [
            2 * BLOCK - 10..2 * BLOCK,
            5 * BLOCK..6 * BLOCK,
            9 * BLOCK..9 * BLOCK + 5
        ]
    );
}

#[test]
fn a_lane_that_is_none_of_them_is_refused() {
    let asked = [
        ((4, 4), BLOCK),
        ((0, 0), BLOCK),
        ((0, 9), BLOCK),
        ((0, 4), BLOCK - 1),
        ((0, 4), 1 << 40),
    ];

    assert!(asked.into_iter().all(|(place, block)| Lane::new(place, block).is_none()));
}

#[test]
fn each_way_to_cut_a_download_has_a_name_of_its_own() {
    let named = [((0, 4), BLOCK), ((1, 4), BLOCK), ((0, 2), BLOCK), ((0, 4), 2 * BLOCK)]
        .map(|(place, block)| Lane::new(place, block).unwrap().tag("film-1"));

    assert_eq!(named, ["film-1-0.4.10000", "film-1-1.4.10000", "film-1-0.2.10000", "film-1-0.4.20000"]);
}
