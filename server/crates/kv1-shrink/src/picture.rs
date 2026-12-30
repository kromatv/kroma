//! What is kept of a picture for those drawn from it.

use crate::plane::Plane;
use crate::sets::OfFilm;
use crate::vectors::Motions;

/// A plane of a picture as the film has it, and as it becomes.
pub(crate) type Both = [Plane; 2];

/// How a picture moved, and its samples.
#[derive(Clone, Debug, Default)]
pub(crate) struct Kept {
    pub(crate) motions: Motions,
    /// The luma, and both planes of the chroma.
    pub(crate) planes: [Both; 3],
}

impl Kept {
    /// Room for a picture of `film`.
    pub(crate) fn new(film: &OfFilm) -> Self {
        let size = |plane: usize| {
            film.size
                .map(|size| size as usize >> usize::from(plane > 0))
        };
        let both = |plane: usize| [(); 2].map(|()| Plane::new(size(plane)));
        Self {
            planes: [0, 1, 2].map(both),
            motions: Motions::default(),
        }
    }
}
