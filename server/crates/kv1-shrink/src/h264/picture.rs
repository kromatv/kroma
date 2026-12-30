//! What is kept of a picture for those drawn from it, and what it is drawn on.

use super::sets::OfFilm;
use super::vectors::Motions;
use crate::plane::Plane;

/// How a picture moved, and its luma as the film has it and as it becomes.
#[derive(Clone, Debug, Default)]
pub(crate) struct Kept {
    pub(crate) motions: Motions,
    pub(crate) both: [Plane; 2],
}

impl Kept {
    pub(crate) fn new(film: &OfFilm) -> Self {
        let size = film.blocks.map(|count| 16 * count);
        Self {
            both: [Plane::new(size), Plane::new(size)],
            motions: Motions::default(),
        }
    }
}
