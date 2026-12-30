use super::{Levels, Order, PLACES, Shapes, Which, read, write};
use crate::code::{Coder, Reader, States, Writer};
use crate::units::AFTER;

const ORDERS: [Order; 3] = [Order::Aslant, Order::Across, Order::Down];

/// A block of `side` samples a side with few levels, small ones for the most part.
fn block(side: usize, seed: usize) -> Vec<i16> {
    let level = |at: usize| {
        let mixed = (at + 1) * (2 * seed + 7919) % 104_729;
        let size = match mixed % 41 {
            0 => 1 + mixed as i32 / 4,
            1..=3 => 3 + mixed as i32 % 60,
            4..=12 => 1,
            _ => 0,
        };
        (if mixed % 2 == 0 { size } else { -size }) as i16
    };
    (0..side * side).map(level).collect()
}

fn ended(mut writer: Writer) -> Vec<u8> {
    writer.end_if(true);
    [&writer.bytes[..], &[0; AFTER]].concat()
}

fn gathered(
    levels: &mut Levels,
    shapes: &Shapes,
    (size, order): (u32, Order),
    block: &[i16],
) -> Which {
    let shape = shapes.of(size, true, order);
    let mark = levels.mark();
    for number in (0..shape.count()).rev() {
        let (column, row) = shape.group(number as u8);
        let at = 4 * ((row << size) + column);
        levels.gather((shape, number), &block[at..], 1 << size);
    }
    levels.since(mark)
}

#[test]
fn levels_are_read_as_they_were_written() {
    let shapes = Shapes::new();
    let all = (2..=5).flat_map(|size| ORDERS.map(|order| (size, order)));

    for (nth, (size, order)) in all.enumerate() {
        let side = 1 << size;
        let shape = shapes.of(size, true, order);
        let was = block(side, nth);
        let mut levels = Levels::new();
        let which = gathered(&mut levels, &shapes, (size, order), &was);
        let mut writer = Writer::new(States::new(0, 32));

        writer.levels(shape, &mut levels, which);
        let bytes = ended(writer);
        let mut reader = Reader::new(States::new(0, 32), &bytes);
        let mut read_again = Levels::new();
        let which = read(&mut reader, shape, &mut read_again);
        let ends = reader.code.ends();

        let mut is = vec![0; side * side];
        for group in read_again.groups(which) {
            read_again.spread((shape, *group), (&mut is, side), |level| level);
        }
        assert_eq!(is, was, "{side} a side, {order:?}");
        assert!(ends);
    }
}

#[test]
fn a_block_without_levels_writes_nothing() {
    let shapes = Shapes::new();
    let mut levels = Levels::new();
    let which = gathered(&mut levels, &shapes, (3, Order::Aslant), &[0; 64]);
    let mut writer = Writer::new(States::new(0, 32));

    write(
        &mut writer,
        shapes.of(3, true, Order::Aslant),
        (&levels, which),
    );

    assert!(which.is_none());
    assert_eq!(ended(writer).len(), 2 + AFTER);
}

#[test]
fn a_hidden_sign_is_told_by_whether_the_sizes_add_up_to_an_even_number() {
    let shapes = Shapes::new();
    let shape = shapes.of(2, true, Order::Aslant);
    let read_with = |levels: [i16; PLACES], hides_signs: bool| {
        let mut all = Levels::new();
        let which = gathered(&mut all, &shapes, (2, Order::Aslant), &levels);
        let mut writer = Writer::new(States::new(0, 32));
        writer.levels(shape, &mut all, which);
        writer.plain(8, 0);
        let bytes = ended(writer);
        let mut reader = Reader::new(States::new(0, 32), &bytes);
        let mut found = Levels::new();
        found.hides_signs = hides_signs;
        let which = read(&mut reader, shape, &mut found);
        found.of(found.group(which, 0)).to_vec()
    };
    let far_apart = [-1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0];
    let odd = [-1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 0, 0, 0, 0, 0];

    assert_eq!(read_with(far_apart, false), [1, -1]);
    assert_eq!(read_with(far_apart, true), [1, 1]);
    assert_eq!(read_with(odd, true), [2, -1]);
}

#[test]
fn a_group_whose_levels_all_come_to_nothing_is_not_kept() {
    let shapes = Shapes::new();
    let mut levels = Levels::new();
    let was = [4, -1, 0, 0, 1, 0, 0, 0, 0, 0, 0, -7, 0, 0, 0, 0];
    let which = gathered(&mut levels, &shapes, (2, Order::Aslant), &was);
    let group = levels.group(which, 0);

    let mark = levels.mark();
    levels.coarsen(group, |level| level / 3);
    let halved = levels.since(mark);
    let mark = levels.mark();
    levels.coarsen(group, |_| 0);

    assert_eq!(levels.of(levels.group(halved, 0)), [-2, 1]);
    assert!(levels.since(mark).is_none());
}

#[test]
fn groups_are_put_in_the_order_they_are_written_in() {
    let mut levels = Levels::new();
    for number in [2, 0, 3, 1] {
        levels.keep(number, 1, &[number as i16 + 1; PLACES]);
    }

    levels.sort_since(1);

    let numbers = levels.groups(levels.since(0)).iter();
    assert_eq!(
        numbers.map(|group| group.number).collect::<Vec<_>>(),
        [2, 3, 1, 0]
    );
}

#[test]
fn a_level_larger_than_any_may_be_is_read_to_its_end() {
    const AFTER_IT: u32 = 0xA5;
    let shapes = Shapes::new();
    let shape = shapes.of(2, true, Order::Aslant);
    let mut writer = Writer::new(States::new(0, 32));
    for at in shape.last {
        writer.flag(at, false);
    }
    writer.flag(shape.is_deep + 1, true);
    writer.flag(shape.is_deeper, true);
    let (sign, twenty_ones, seventeen_bits) =
        ([(1, 0)], [(16, 0xFFFF), (5, 0b11110)], [(1, 1), (16, 9)]);
    for (width, number) in sign.into_iter().chain(twenty_ones).chain(seventeen_bits) {
        writer.plain(width, number);
    }
    writer.plain(8, AFTER_IT);
    let bytes = ended(writer);

    let mut reader = Reader::new(States::new(0, 32), &bytes);
    let which = read(&mut reader, shape, &mut Levels::new());

    assert_eq!(which.len(), 1);
    assert_eq!(reader.plain(8, 0), AFTER_IT);
}
