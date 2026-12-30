//! Films in H.264.

mod alone;
mod block;
mod code;
mod draw;
mod edges;
mod leaf;
mod leaning;
mod left;
mod levels;
mod moved;
mod orders;
mod picture;
mod run;
mod scale;
mod sets;
mod slice;
mod turns;
mod vectors;
mod walk;

pub(crate) use run::Room;
use scale::Scales;
use sets::Sets;

/// Makes the pictures of an H.264 film smaller.
pub(crate) struct Shrinker {
    sets: Sets,
    scales: Scales,
}

impl Shrinker {
    /// For the film whose file holds `record`, and what a file with the smaller pictures
    /// is to hold in its place.
    pub(crate) fn new(record: &[u8]) -> Option<(Self, Vec<u8>)> {
        let (sets, record) = Sets::read(record)?;
        let scales = Scales::new();
        Some((Self { sets, scales }, record))
    }

    pub(crate) fn knows(&self, pictures: &[&[u8]]) -> bool {
        run::is_known(&self.sets, pictures)
    }

    pub(crate) fn shrink(&self, room: &mut Room, pictures: &[&[u8]]) -> Option<Vec<Vec<u8>>> {
        run::shrink((&self.sets, &self.scales), room, pictures)
    }
}
