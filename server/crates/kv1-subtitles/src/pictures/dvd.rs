//! The subtitles of a DVD: four colours of sixteen, two fields of rows, and the
//! orders that say when they are shown.

use super::bitmap::{Bitmap, Colour};
use super::{Drawn, Picture};

const SCREEN: (u16, u16) = (720, 576);
const COLOURS: usize = 16;
// A date counts 1024 ticks of a clock of 90 kHz.
const TICKS: i64 = 1024;
const TICKS_A_MILLISECOND: i64 = 90;

pub(super) struct Dvd {
    screen: (u16, u16),
    colours: [[u8; 3]; COLOURS],
}

#[derive(Default)]
struct Orders {
    starts: Option<i64>,
    stops: Option<i64>,
    // The colour and the cover of each of the four, the last one first.
    colours: [u8; 2],
    covers: [u8; 2],
    // Left, right, top and bottom.
    sides: [u16; 4],
    fields: [usize; 2],
}

impl Dvd {
    /// `told` is the head of an `.idx` file.
    pub(super) fn read(told: &str) -> Self {
        let value = |name: &str| {
            let named = |line: &str| {
                Some(
                    line.trim()
                        .strip_prefix(name)?
                        .trim_start_matches([':', ' '])
                        .to_owned(),
                )
            };
            told.lines().find_map(named).unwrap_or_default()
        };
        let screen = value("size")
            .split_once('x')
            .and_then(|(wide, high)| Some((wide.trim().parse().ok()?, high.trim().parse().ok()?)));
        // Sixteen greys where the file has no colours: the shades still read.
        let mut colours = std::array::from_fn(|nth| [(nth * 17) as u8; 3]);
        for (colour, told) in colours.iter_mut().zip(value("palette").split(',')) {
            if let Ok(told) = u32::from_str_radix(told.trim(), 16) {
                let [_, red, green, blue] = told.to_be_bytes();
                *colour = [red, green, blue];
            }
        }
        Self {
            screen: screen.unwrap_or(SCREEN),
            colours,
        }
    }

    pub(super) fn read_one(&self, bytes: &[u8]) -> Option<Drawn> {
        let orders = orders(bytes)?;
        let [left, right, top, bottom] = orders.sides;
        let size = (right.checked_sub(left)? + 1, bottom.checked_sub(top)? + 1);
        let mut bitmap = Bitmap::new(size, self.shades(&orders))?;
        for (first, from) in orders.fields.iter().enumerate() {
            field(bytes.get(*from..)?, (first, &mut bitmap));
        }
        let after = orders.starts.unwrap_or(0);
        Some(Drawn {
            screen: self.screen,
            after,
            lasting: orders
                .stops
                .map(|stops| stops - after)
                .filter(|lasting| *lasting > 0),
            pictures: Picture::of((left, top), &bitmap).into_iter().collect(),
        })
    }

    fn shades(&self, orders: &Orders) -> Vec<Colour> {
        let four = |[high, low]: [u8; 2]| [low & 15, low >> 4, high & 15, high >> 4];
        let shades = four(orders.colours).into_iter().zip(four(orders.covers));
        let shade = |(colour, cover): (u8, u8)| {
            let [red, green, blue] = self.colours[usize::from(colour)];
            [red, green, blue, cover * 17]
        };
        shades.map(shade).collect()
    }
}

fn number(bytes: &[u8], at: usize) -> Option<usize> {
    Some(usize::from(u16::from_be_bytes(
        *bytes.get(at..)?.first_chunk()?,
    )))
}

fn orders(bytes: &[u8]) -> Option<Orders> {
    let mut orders = Orders::default();
    let mut at = number(bytes, 2)?;
    loop {
        let date = number(bytes, at)? as i64 * TICKS / TICKS_A_MILLISECOND;
        let next = number(bytes, at + 2)?;
        orders.take(bytes.get(at + 4..)?, date);
        if next <= at {
            break;
        }
        at = next;
    }
    Some(orders)
}

impl Orders {
    fn take(&mut self, orders: &[u8], date: i64) {
        let mut left = orders;
        while let Some((order, told, after)) = first(left) {
            self.follow(order, told, date);
            left = after;
        }
    }

    fn follow(&mut self, order: u8, told: &[u8], date: i64) {
        match (order, told) {
            (0 | 1, _) => {
                self.starts.get_or_insert(date);
            }
            (2, _) => self.stops = Some(date),
            (3, [one, two]) => self.colours = [*one, *two],
            (4, [one, two]) => self.covers = [*one, *two],
            (5, [a, b, c, d, e, f]) => {
                let ([left, right], [top, bottom]) = (pair([*a, *b, *c]), pair([*d, *e, *f]));
                self.sides = [left, right, top, bottom];
            }
            (6, [a, b, c, d]) => {
                self.fields = [[*a, *b], [*c, *d]].map(|at| u16::from_be_bytes(at).into());
            }
            _ => {}
        }
    }
}

// The first of `orders`, what it is told, and what comes after it.
fn first(orders: &[u8]) -> Option<(u8, &[u8], &[u8])> {
    let (order, told) = orders.split_first()?;
    let (told, after) = told.split_at_checked(length(*order, told)?)?;
    Some((*order, told, after))
}

// How many bytes `order` is told. `None` for the end of the list.
fn length(order: u8, told: &[u8]) -> Option<usize> {
    match order {
        0..=2 => Some(0),
        3 | 4 => Some(2),
        5 => Some(6),
        6 => Some(4),
        7 => number(told, 0).map(|length| length.max(2)),
        _ => None,
    }
}

// Two numbers of twelve bits.
fn pair(bytes: [u8; 3]) -> [u16; 2] {
    let [a, b, c] = bytes.map(u16::from);
    [a << 4 | b >> 4, (b & 15) << 8 | c]
}

// Every other row from `first`, in runs of one colour.
fn field(coded: &[u8], (first, bitmap): (usize, &mut Bitmap)) {
    let height = usize::from(bitmap.size().1);
    let mut at = 0;
    for y in (first..height).step_by(2) {
        let row = bitmap.row(y);
        let mut x = 0;
        while x < row.len() {
            let Some((colour, count, after)) = run(coded, at) else {
                return;
            };
            let until = x.saturating_add(count).min(row.len());
            row[x..until].fill(colour);
            (x, at) = (until, after);
        }
        at = at.next_multiple_of(2);
    }
}

// The run that begins at the half byte `at`, in 4, 8, 12 or 16 bits: the shorter
// it is, the fewer pixels it can hold. One of none goes to the end of its row.
fn run(coded: &[u8], at: usize) -> Option<(u8, usize, usize)> {
    let mut value = 0;
    let mut at = at;
    for least in [4, 16, 64, 0] {
        let byte = coded.get(at / 2)?;
        let half = if at % 2 == 0 { byte >> 4 } else { byte & 15 };
        value = value << 4 | usize::from(half);
        at += 1;
        if value >= least {
            break;
        }
    }
    let count = if value < 4 { usize::MAX } else { value >> 2 };
    Some(((value & 3) as u8, count, at))
}

#[cfg(test)]
mod tests;
