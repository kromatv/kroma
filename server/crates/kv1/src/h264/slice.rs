use super::bits::{Bits, Written, kept_apart, plain};
use super::sets::{OfFilm, OfPictures, Order, Sets};
use super::{ANEW, KIND};

const IMPORTANT: u8 = 0x60;

/// The slice `unit` is, made one of a picture that begins a film. What it draws
/// starts at the same bit of a byte as before, since some of it may be told in whole
/// bytes: `None` where no head brings it there.
pub(super) fn begun_anew(sets: &Sets, unit: &[u8]) -> Option<Vec<u8>> {
    let plain = plain(unit);
    let (head, says) = plain.split_first()?;
    let end = end(says)?;
    let mut slice = Slice::headed((*head, says), sets, 0)?;
    let missing = (8 - slice.out_of_step()) % 8;
    if missing > 0 {
        slice = Slice::headed((*head, says), sets, missing / 2)?;
    }
    if slice.out_of_step() > 0 {
        return None;
    }
    slice.written.copy(&slice.read, end);
    Some(kept_apart(&slice.written.bytes()))
}

// Past the bit that ends what a unit says.
fn end(says: &[u8]) -> Option<usize> {
    let last = says.iter().rposition(|byte| *byte != 0)?;
    Some((last + 1) * 8 - says[last].trailing_zeros() as usize)
}

struct Slice<'a> {
    read: Bits<'a>,
    written: Written,
    padding: usize,
}

impl<'a> Slice<'a> {
    // Its head alone, twice `padding` bits longer than it has to be.
    fn headed((head, says): (u8, &'a [u8]), sets: &Sets, padding: usize) -> Option<Self> {
        let mut slice = Self {
            read: Bits::of(says),
            written: Written::default(),
            padding,
        };
        let anew = u32::from(head & !KIND | IMPORTANT | ANEW);
        slice.written.number(anew, 8);
        let (film, pictures) = slice.begin(sets)?;
        slice.time(film, pictures);
        slice.go_on(pictures, head & IMPORTANT != 0);
        (!slice.read.is_lost).then_some(slice)
    }

    fn out_of_step(&self) -> usize {
        (self.written.len() + 8 - self.read.at % 8) % 8
    }

    // None for one drawn out of other pictures.
    fn begin(&mut self, sets: &Sets) -> Option<(OfFilm, OfPictures)> {
        const ALONE: [u32; 2] = [2, 7];
        let kind = self.keep(|read| {
            read.pass(1);
            read.small()
        });
        let (film, pictures) = sets.named(self.keep(Bits::small))?;
        if film.has_planes_apart {
            self.keep(|read| read.number(2));
        }
        ALONE.contains(&kind).then_some((film, pictures))
    }

    // Which picture of the film it is and when that is shown: the first, at once.
    // Any name will do for it, a longer one too.
    fn time(&mut self, film: OfFilm, pictures: OfPictures) {
        self.read.number(film.number_width);
        self.written.number(0, film.number_width);
        let is_half = !film.is_whole && self.keep(Bits::yes);
        if is_half {
            self.read.lose();
        }
        self.written.number(1 << self.padding, 2 * self.padding + 1);
        let more = match film.order {
            Order::Told { width } => {
                self.read.number(width);
                self.written.number(0, width);
                usize::from(pictures.tells_second_half)
            }
            Order::Counted { is_steady: false } => 1 + usize::from(pictures.tells_second_half),
            Order::Counted { is_steady: true } | Order::AsDecoded => 0,
        };
        self.read.pass(more);
        self.written.number((1 << more) - 1, more);
    }

    // The rest of the head, up to what the slice draws.
    fn go_on(&mut self, pictures: OfPictures, is_leaned_on: bool) {
        const FORGET_NOTHING_MORE: (u32, usize) = (0, 2);
        if pictures.may_repeat {
            self.keep(|read| read.pass(1));
        }
        if is_leaned_on {
            pass_what_is_forgotten(&mut self.read);
        }
        self.written
            .number(FORGET_NOTHING_MORE.0, FORGET_NOTHING_MORE.1);
        self.keep(|read| read.pass(1));
        if pictures.tells_smoothing {
            self.keep(pass_smoothing);
        }
        if pictures.is_in_whole_bytes {
            self.read.next_whole_byte();
            self.written.fill(1);
        }
    }

    // Writes what `read` goes over as it is.
    fn keep<T>(&mut self, read: impl FnOnce(&mut Bits<'a>) -> T) -> T {
        let from = self.read.clone();
        let found = read(&mut self.read);
        self.written.copy(&from, self.read.at);
        found
    }
}

// Which pictures before it need not be held any more.
fn pass_what_is_forgotten(read: &mut Bits) {
    const TOLD_BY_TWO: u32 = 3;
    const ALL: u32 = 5;
    let mut goes_on = read.yes();
    while goes_on {
        match read.small() {
            0 => goes_on = false,
            TOLD_BY_TWO => read.pass(2),
            ALL => {}
            _ => read.pass(1),
        }
    }
}

fn pass_smoothing(read: &mut Bits) {
    const NONE: u32 = 1;
    if read.small() != NONE {
        read.pass(2);
    }
}
