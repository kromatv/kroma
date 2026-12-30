use super::{plain, sse};

const ALL: [[i16; 8]; 4] = [
    [0, 1, -1, 2, -300, 512, 32767, -32768],
    [5, -7, 0, 0, 16384, -16384, 32767, -32768],
    [-32768, -32768, 32767, 12345, -12345, 3, -3, 0],
    [0; 8],
];

fn each_pair(check: impl Fn([i16; 8], [i16; 8])) {
    for one in ALL {
        for other in ALL {
            check(one, other);
        }
    }
}

#[test]
fn both_kinds_of_eight_say_the_same() {
    macro_rules! same {
        ($($step:ident)*) => {
            each_pair(|one, other| {
                $(
                    let fast = sse::Eight::of(&one).$step(sse::Eight::of(&other)).each();
                    let plain = plain::Eight::of(&one).$step(plain::Eight::of(&other)).each();
                    assert_eq!(fast, plain, "{} of {one:?} and {other:?}", stringify!($step));
                )*
            });
        };
    }

    same!(plus minus plus_held minus_held or times times_high share most least);
    same!(on_side_of evens with_evens);
}

#[test]
fn both_kinds_weave_alike() {
    macro_rules! same {
        ($($step:ident)*) => {
            each_pair(|one, other| {
                $(
                    let fast = sse::Eight::of(&one).$step(sse::Eight::of(&other)).map(sse::Eight::each);
                    let plain = plain::Eight::of(&one).$step(plain::Eight::of(&other)).map(plain::Eight::each);
                    assert_eq!(fast, plain, "{}", stringify!($step));
                )*
            });
        };
    }

    same!(woven woven_pairs woven_halves);
}

#[test]
fn both_kinds_tell_alike_what_there_is() {
    each_pair(|one, other| {
        let (fast, plain) = (sse::Eight::of(&one), plain::Eight::of(&one));
        let (more, plain_more) = (sse::Eight::of(&other), plain::Eight::of(&other));

        assert_eq!(fast.told(more), plain.told(plain_more));
        assert_eq!(fast.is_nothing(), plain.is_nothing());
        assert_eq!(fast.size().each(), plain.size().each());
        assert_eq!(fast.halved().each(), plain.halved().each());
        assert_eq!(fast.without(5).each(), plain.without(5).each());
        assert_eq!(fast.turned_round().each(), plain.turned_round().each());
    });
}

#[test]
fn both_kinds_add_pairs_alike() {
    each_pair(|one, by| {
        let one = one.map(|one| one / 2);
        let fast = sse::Eight::of(&one)
            .sums(sse::Eight::of(&by))
            .plus(sse::Four::all(8))
            .minus(sse::Four::all(-5));
        let plain = plain::Eight::of(&one)
            .sums(plain::Eight::of(&by))
            .plus(plain::Four::all(8))
            .minus(plain::Four::all(-5));

        assert_eq!(fast.without(fast, 4).each(), plain.without(plain, 4).each());
    });
    assert_eq!(sse::Eight::all(-9).each(), plain::Eight::all(-9).each());
    assert_eq!(
        sse::Eight::of_four(&[1, -2, 3, -4]).each(),
        plain::Eight::of_four(&[1, -2, 3, -4]).each()
    );
}

#[test]
fn a_part_is_rounded_to_the_nearest() {
    let parts = [16384, -16384, 1, 32767, 11529, -8192, 23, 0];

    each_pair(|one, _| {
        let fast = sse::Eight::of(&one).part(sse::Eight::of(&parts)).each();
        let plain = plain::Eight::of(&one).part(plain::Eight::of(&parts)).each();
        assert_eq!(fast, plain);
    });
}

#[test]
fn a_row_of_a_small_block_leaves_what_lies_after_it() {
    let one = ALL[0];
    let row = |side: usize| {
        let mut all = [7; 10];
        super::Eight::of_side(side, &one, 0).put_side(side, &mut all, 1);
        all
    };

    assert_eq!(row(4), [7, 0, 1, -1, 2, 7, 7, 7, 7, 7]);
    assert_eq!(row(8), [7, 0, 1, -1, 2, -300, 512, 32767, -32768, 7]);
}
