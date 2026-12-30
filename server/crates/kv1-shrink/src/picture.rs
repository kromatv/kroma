//! What is kept of a picture for those drawn from it.

use crate::plane::Plane;
use crate::sets::OfFilm;
use crate::vectors::Motions;

/// The luma of a picture as the film has it, and as it becomes. The chroma is the same in
/// both, and is never drawn.
pub(crate) type Both = [Plane; 2];

/// How a picture moved, and its samples.
#[derive(Clone, Debug, Default)]
pub(crate) struct Kept {
    pub(crate) motions: Motions,
    pub(crate) both: Both,
}

impl Kept {
    /// Room for a picture of `film`.
    pub(crate) fn new(film: &OfFilm) -> Self {
        let size = film.size.map(|size| size as usize);
        Self {
            both: [Plane::new(size), Plane::new(size)],
            motions: Motions::default(),
        }
    }
}
