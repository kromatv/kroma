use super::bands::Bands;
use super::head::Head;
use super::told::{self, Last, Told};
use super::wide::{Part, Width};
use crate::bits::Bits;

/// What one element of a track tells of its high notes, from frame to frame.
pub(super) struct Telling {
    /// How many samples a second there are with the high notes.
    rate: u32,
    by: Option<(Head, Bands)>,
    last: Last,
    width: Width,
}

/// What a frame tells of the channels of an element.
#[derive(Default)]
pub(super) struct Heard {
    /// None before the track says how it tells them.
    pub(super) told: Vec<Told>,
    /// Whether the bands are others than before.
    pub(super) begins: bool,
    /// Of one channel that is to be two. Empty where nothing is told of it.
    pub(super) parts: Vec<Part>,
}

impl Telling {
    /// Goes by `head` until the track says otherwise.
    pub(super) fn of(rate: u32, head: Option<Head>) -> Self {
        Self {
            rate,
            by: head.and_then(|head| Some((head, Bands::of(&head, rate)?))),
            last: Last::default(),
            width: Width::default(),
        }
    }

    pub(super) fn by(&self) -> Option<(&Head, &Bands)> {
        self.by.as_ref().map(|(head, bands)| (head, bands))
    }

    /// Reads what there is before the bit at `until`, or `None` where it is damaged.
    pub(super) fn read(
        &mut self,
        bits: &mut Bits<'_>,
        (count, until): (usize, usize),
    ) -> Option<Heard> {
        let begins = bits.flag() && self.change(Head::read(bits))?;
        if begins {
            self.last = Last::default();
        }
        let Some((head, bands)) = &self.by else {
            return Some(Heard::default());
        };
        let told = told::read(bits, (head, bands), (count, &mut self.last))?;
        let parts = match more(bits) {
            Some(mut more) if count == 1 => self.width.read(&mut more)?,
            _ => Vec::new(),
        };
        let heard = Heard {
            told,
            begins,
            parts,
        };
        (bits.passed() <= until).then_some(heard)
    }

    // Says whether the bands change.
    fn change(&mut self, head: Head) -> Option<bool> {
        let before = self.by.as_ref().map(|(before, _)| *before);
        if before == Some(head) {
            return Some(false);
        }
        self.by = Some((head, Bands::of(&head, self.rate)?));
        Some(before.is_none_or(|before| before.cut != head.cut))
    }
}

// Goes past what comes after the levels. Gives what makes one channel two, where that is
// what it is.
fn more<'a>(bits: &mut Bits<'a>) -> Option<Bits<'a>> {
    const MOST: u32 = 15;
    const WIDTH: u32 = 2;
    if !bits.flag() {
        return None;
    }
    let bytes = match bits.take(4) {
        MOST => MOST + bits.take(8),
        bytes => bytes,
    };
    let mut more = bits.clone();
    bits.skip(8 * bytes as usize);
    (bytes > 0 && more.take(2) == WIDTH).then_some(more)
}

#[cfg(test)]
mod tests;
