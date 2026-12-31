use crate::aac::layout::{ALONE, Element, LOW, PAIR};
use crate::aac::stream::Stream;
use crate::room::Place::{self, Left, Middle, Right};

/// The elements a frame may have, and which channels each one is.
#[derive(Clone)]
pub(super) struct Parts(Vec<Part>);

#[derive(Clone)]
struct Part {
    kind: u32,
    /// Which of its kind it is, where the track tells its channels one by one. The
    /// usual sets go by the order in the frame.
    nth: Option<u32>,
    first: usize,
}

impl Parts {
    /// Those of a track, and where each of their channels is heard. One of one or two
    /// channels may turn to the other, as some that are broadcast do.
    pub(super) fn of(stream: &Stream) -> (Self, Vec<Place>) {
        let told = stream.elements();
        let others: [(u32, &[Place]); 2] = [(ALONE, &[Middle]), (PAIR, &[Left, Right])];
        let turned = others
            .into_iter()
            .filter(|(kind, _)| matches!(told, [only] if only.kind != *kind));
        let each = told
            .iter()
            .map(|Element { kind, places, .. }| (*kind, *places));
        let mut heard = Vec::new();
        let mut parts = Vec::new();
        for (at, (kind, places)) in each.chain(turned).enumerate() {
            let nth = told.get(at).map(|element| element.nth);
            parts.push(Part {
                kind,
                nth: nth.filter(|_| stream.is_listed()),
                first: heard.len(),
            });
            heard.extend(places);
        }
        (Self(parts), heard)
    }

    /// The first channel of the element that is `nth` of its `kind` by the frame, which
    /// has it once. Some tell the bass as a channel like the others.
    pub(super) fn take(&mut self, (kind, nth): (u32, u32)) -> Option<usize> {
        let at = |kind: u32| {
            let is_it = |part: &Part| part.kind == kind && part.nth.is_none_or(|of| of == nth);
            self.0.iter().position(is_it)
        };
        let at = at(kind).or_else(|| at(LOW).filter(|_| kind == ALONE))?;
        Some(self.0.remove(at).first)
    }
}

#[cfg(test)]
mod tests;
