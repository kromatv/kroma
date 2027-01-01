use super::bands::Bands;
use super::head::Head;
use super::told::{self, Last, Told};
use crate::bits::Bits;

/// What one element of a track tells of its high notes, from frame to frame.
pub(super) struct Telling {
    /// How many samples a second there are with the high notes.
    rate: u32,
    by: Option<(Head, Bands)>,
    last: Last,
}

/// What a frame tells of the channels of an element.
#[derive(Default)]
pub(super) struct Heard {
    /// None before the track says how it tells them.
    pub(super) told: Vec<Told>,
    /// Whether the bands are others than before.
    pub(super) begins: bool,
}

impl Telling {
    /// Goes by `head` until the track says otherwise.
    pub(super) fn of(rate: u32, head: Option<Head>) -> Self {
        Self {
            rate,
            by: head.and_then(|head| Some((head, Bands::of(&head, rate)?))),
            last: Last::default(),
        }
    }

    pub(super) fn by(&self) -> Option<(&Head, &Bands)> {
        self.by.as_ref().map(|(head, bands)| (head, bands))
    }

    /// Reads what there is before the bit at `until`, or `None` where it is damaged or
    /// holds what is not read here.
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
        let is_whole = !is_widened(bits) && bits.passed() <= until;
        is_whole.then_some(Heard { told, begins })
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

// Whether one channel is told to be two, which is not read here.
fn is_widened(bits: &mut Bits<'_>) -> bool {
    const MOST: u32 = 15;
    const WIDENED: u32 = 2;
    if !bits.flag() {
        return false;
    }
    let bytes = match bits.take(4) {
        MOST => MOST + bits.take(8),
        bytes => bytes,
    };
    let kind = bits.peek(2);
    bits.skip(8 * bytes as usize);
    bytes > 0 && kind == WIDENED
}

#[cfg(test)]
mod tests;
