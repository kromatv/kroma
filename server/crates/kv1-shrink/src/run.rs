//! Pictures one after another, from one that needs none before it on.

mod drawing;
mod orders;
mod picture;
mod room;

use crate::exact::Turns;
use crate::levels::Shapes;
use crate::sets::Sets;
use crate::shelf::read;
use picture::Read;
pub(crate) use room::Room;

/// What every run of a film is made smaller by.
pub(crate) struct Tools {
    pub(crate) shapes: Shapes,
    pub(crate) turns: Turns,
}

impl Tools {
    pub(crate) fn new() -> Self {
        Self {
            shapes: Shapes::new(),
            turns: Turns::new(),
        }
    }
}

/// Whether what comes before the trees of `pictures` is known here.
pub(crate) fn is_known(sets: &Sets, pictures: &[&[u8]]) -> bool {
    read::<Read>(sets, pictures).is_some()
}

/// Makes a run of `pictures` smaller, each as the units a file holds. `None` where
/// one of them is not understood to its end.
pub(crate) fn shrink(
    (sets, tools): (&Sets, &Tools),
    room: &mut Room,
    pictures: &[&[u8]],
) -> Option<Vec<Vec<u8>>> {
    let read: Vec<Read> = read(sets, pictures)?;
    room.begin();
    let pictures = read.iter().zip(pictures.iter().copied());
    pictures
        .map(|picture| room.shrink(tools, picture))
        .collect()
}
