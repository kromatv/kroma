//! Pictures one after another, from one that needs none before it on.

mod drawing;
mod picture;
mod room;

use super::scale::Scales;
use super::sets::Sets;
use crate::shelf::read;
use picture::Read;
pub(crate) use room::Room;

/// Whether what comes before the squares of `pictures` is known here.
pub(crate) fn is_known(sets: &Sets, pictures: &[&[u8]]) -> bool {
    read::<Read>(sets, pictures).is_some()
}

/// Makes a run of `pictures` smaller, each as the units a file holds. `None` where one of
/// them is not understood to its end.
pub(crate) fn shrink(
    (sets, scales): (&Sets, &Scales),
    room: &mut Room,
    pictures: &[&[u8]],
) -> Option<Vec<Vec<u8>>> {
    let read: Vec<Read> = read(sets, pictures)?;
    room.begin();
    read.iter()
        .map(|picture| room.shrink(scales, picture))
        .collect()
}
