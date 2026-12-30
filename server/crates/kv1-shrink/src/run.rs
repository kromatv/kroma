//! Pictures one after another, from one that needs none before it on.

mod drawing;
mod orders;
mod picture;
mod room;

use crate::Effort;
use crate::exact::Turns;
use crate::levels::Shapes;
use crate::sets::{Sets, Smaller, Way};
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

/// What a run is made smaller by, and how much.
#[derive(Clone, Copy)]
pub(crate) struct By<'a> {
    pub(crate) tools: &'a Tools,
    pub(crate) effort: Effort,
    /// How much further than usual the levels go where the chroma goes with them.
    further: i32,
}

impl<'a> By<'a> {
    fn new((tools, effort): (&'a Tools, Effort), pictures: &[Read]) -> Self {
        Self {
            tools,
            effort,
            further: picture::further(pictures),
        }
    }

    /// How the smaller pictures are decoded of those that were in `way`.
    fn smaller(self, way: &Way) -> Smaller {
        match self.effort {
            Effort::Less => way.smaller[0],
            Effort::More => way.smaller[1].and(self.further),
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
    (sets, by): (&Sets, (&Tools, Effort)),
    room: &mut Room,
    pictures: &[&[u8]],
) -> Option<Vec<Vec<u8>>> {
    let read: Vec<Read> = read(sets, pictures)?;
    let by = By::new(by, &read);
    room.begin();
    let pictures = read.iter().zip(pictures.iter().copied());
    pictures.map(|picture| room.shrink(by, picture)).collect()
}
