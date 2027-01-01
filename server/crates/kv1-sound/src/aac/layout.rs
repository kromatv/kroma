use crate::bits::Bits;
use crate::room::Place::{
    self, AroundLeft, AroundRight, Bass, Behind, FarLeft, FarRight, Left, Middle, Right,
};

pub(super) const ALONE: u32 = 0;
pub(super) const PAIR: u32 = 1;
pub(super) const LOW: u32 = 3;

/// What a frame holds of one or two channels.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(super) struct Element {
    pub(super) kind: u32,
    /// Which of that kind it is.
    pub(super) nth: u32,
    pub(super) places: &'static [Place],
}

const fn element(kind: u32, nth: u32, places: &'static [Place]) -> Element {
    Element { kind, nth, places }
}

const FRONT: &[Place] = &[Left, Right];
const AROUND: &[Place] = &[AroundLeft, AroundRight];
const FAR: &[Place] = &[FarLeft, FarRight];

const CENTRE: Element = element(ALONE, 0, &[Middle]);
const SIDES: Element = element(PAIR, 0, FRONT);
const BEHIND: Element = element(PAIR, 1, AROUND);
const DEEP: Element = element(LOW, 0, &[Bass]);

/// What each of the usual sets of channels is made of, by the number it goes by.
const USUAL: [&[Element]; 8] = [
    &[],
    &[CENTRE],
    &[SIDES],
    &[CENTRE, SIDES],
    &[CENTRE, SIDES, element(ALONE, 1, &[Behind])],
    &[CENTRE, SIDES, BEHIND],
    &[CENTRE, SIDES, BEHIND, DEEP],
    &[CENTRE, SIDES, BEHIND, element(PAIR, 2, FAR), DEEP],
];

/// What the usual set of so many channels is made of.
pub(super) fn usual(channels: usize) -> &'static [Element] {
    USUAL.get(channels).copied().unwrap_or_default()
}

/// What the frames of a track hold, for a decoder that was given `config`, or `None`
/// where that does not say which channels it has.
pub(super) fn elements(config: &mut Bits<'_>) -> Option<Vec<Element>> {
    const TOLD_IN_FULL: u32 = 0xF;
    const FLAGS: usize = 3;
    let (kind, rate, channels) = (config.take(5), config.take(4), config.take(4));
    if !matches!(kind, 2 | 5 | 29) || rate == TOLD_IN_FULL {
        return None;
    }
    let elements = if (kind, channels) == (2, 0) {
        config.skip(FLAGS);
        listed(config)
    } else {
        usual(channels as usize).to_vec()
    };
    (!elements.is_empty()).then_some(elements)
}

/// The channels one by one, where they are not one of the usual sets.
pub(super) fn listed(bits: &mut Bits<'_>) -> Vec<Element> {
    const BEFORE: usize = 4 + 2 + 4;
    const MIXED_DOWN: [usize; 3] = [4, 4, 3];
    bits.skip(BEFORE);
    let [front, side, back] = [(); 3].map(|()| bits.take(4));
    let (low, told_of, joined) = (bits.take(2), bits.take(3), bits.take(4));
    MIXED_DOWN.into_iter().for_each(|told| bits.skip_told(told));
    let mut run = |count: u32, [alone, pair]: [&'static [Place]; 2]| -> Vec<Element> {
        let each = (0..count).map(|_| (bits.take(1), bits.take(4)));
        each.map(|(kind, nth)| element(kind, nth, if kind == PAIR { pair } else { alone }))
            .collect()
    };
    let mut elements = run(front, [&[Middle], FRONT]);
    // What ffmpeg makes has the bass there, among those at the sides.
    elements.extend(run(side, [&[Bass], AROUND]));
    let is_around = elements.iter().any(|element| element.places == AROUND);
    elements.extend(run(back, [&[Behind], if is_around { FAR } else { AROUND }]));
    elements.extend((0..low).map(|_| element(LOW, bits.take(4), &[Bass])));
    bits.skip(4 * told_of as usize + 5 * joined as usize);
    elements
}

#[cfg(test)]
mod tests;
