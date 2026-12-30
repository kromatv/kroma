//! What is kept of a picture for those drawn from it.

use crate::drift::Plane;
use crate::sets::OfFilm;
use crate::vectors::Motions;

/// How a picture moved, and how far its luma and its chroma have drifted.
#[derive(Clone, Debug, Default)]
pub(crate) struct Kept {
    pub(crate) motions: Motions,
    pub(crate) drift: [Plane; 2],
}

impl Kept {
    /// Room for a picture of `film`.
    pub(crate) fn new(film: &OfFilm) -> Self {
        let [across, down] = film.size.map(|size| size as usize / 2);
        Self {
            motions: Motions::default(),
            drift: [Plane::new([across, down]), Plane::new([across, down / 2])],
        }
    }

    /// Lets others be drawn from it.
    pub(crate) fn end(&mut self) {
        let [luma, chroma] = &mut self.drift;
        luma.repeat_edges::<1>();
        chroma.repeat_edges::<2>();
    }
}
