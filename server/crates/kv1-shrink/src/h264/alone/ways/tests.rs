use super::*;

/// The samples round a block of four: those above it from `A` on, with the four further
/// along, those at its left from `I` on, and the corner.
const LINE_OF_FOUR: &str = "LKJIMABCDEFGH";

/// What the samples of a block of four are the mean of.
fn drawn(way: u8) -> Vec<String> {
    let maps = maps(4);
    let map = &maps[usize::from(way - FIRST)][..16];
    let sample = |at: usize| &LINE_OF_FOUR[at.clamp(1, 13) - 1..at.clamp(1, 13)];
    let mean = |from: &u8| {
        let from = usize::from(*from);
        if from < THREE {
            return [sample(from), sample(from + 1)].concat();
        }
        let middle = from - THREE;
        [middle - 1, middle, middle + 1].map(sample).concat()
    };
    let rows = map.chunks(4);
    rows.map(|row| row.iter().map(mean).collect::<Vec<_>>().join(" "))
        .collect()
}

#[test]
fn down_to_the_left() {
    assert_eq!(
        drawn(3),
        [
            "ABC BCD CDE DEF",
            "BCD CDE DEF EFG",
            "CDE DEF EFG FGH",
            "DEF EFG FGH GHH"
        ]
    );
}

#[test]
fn down_to_the_right() {
    assert_eq!(
        drawn(4),
        [
            "IMA MAB ABC BCD",
            "JIM IMA MAB ABC",
            "KJI JIM IMA MAB",
            "LKJ KJI JIM IMA"
        ]
    );
}

#[test]
fn more_down_than_to_the_right() {
    assert_eq!(
        drawn(5),
        [
            "MA AB BC CD",
            "IMA MAB ABC BCD",
            "JIM MA AB BC",
            "KJI IMA MAB ABC"
        ]
    );
}

#[test]
fn more_to_the_right_than_down() {
    assert_eq!(
        drawn(6),
        [
            "IM IMA MAB ABC",
            "JI JIM IM IMA",
            "KJ KJI JI JIM",
            "LK LKJ KJ KJI"
        ]
    );
}

#[test]
fn more_down_than_to_the_left() {
    assert_eq!(
        drawn(7),
        [
            "AB BC CD DE",
            "ABC BCD CDE DEF",
            "BC CD DE EF",
            "BCD CDE DEF EFG"
        ]
    );
}

#[test]
fn up_to_the_right() {
    assert_eq!(
        drawn(8),
        [
            "JI KJI KJ LKJ",
            "KJ LKJ LK LLK",
            "LK LLK LL LL",
            "LL LL LL LL"
        ]
    );
}

#[test]
fn each_way_is_the_one_kept() {
    assert_eq!([maps(4), maps(8)], MAPS);
    assert_eq!(map(8, 5), &MAPS[1][2]);
}
