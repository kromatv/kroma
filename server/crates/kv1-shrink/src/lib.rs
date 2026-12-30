#![doc = include_str!("../README.md")]

mod bits;
mod coarser;
mod code;
mod draw;
mod edges;
mod exact;
mod lanes;
mod leaf;
mod leaning;
mod left;
mod levels;
mod moved;
mod offsets;
mod picture;
mod plane;
mod run;
mod sets;
mod slice;
mod tree;
mod units;
mod vectors;

pub use run::Room;

use run::Tools;
use sets::Sets;

/// Makes the pictures of one film smaller.
pub struct Shrinker {
    sets: Sets,
    record: Vec<u8>,
    tools: Tools,
}

impl Shrinker {
    /// For the film whose file holds `record`, an `HEVCDecoderConfigurationRecord`.
    /// `None` where its pictures may be coded in a way that is not known here.
    pub fn new(record: &[u8]) -> Option<Self> {
        let (sets, record) = Sets::read(record)?;
        Some(Self {
            sets,
            record,
            tools: Tools::new(),
        })
    }

    /// What a file with the smaller pictures is to hold in place of the record. The
    /// pictures of the film as they are can be read by it too.
    pub fn record(&self) -> &[u8] {
        &self.record
    }

    /// Whether `pictures`, which follow each other in the file from one a player can
    /// begin with on, say of themselves that they are coded in a way that is known
    /// here. They are not gone through for it.
    pub fn knows(&self, pictures: &[&[u8]]) -> bool {
        run::is_known(&self.sets, pictures)
    }

    /// Makes `pictures` smaller, which follow each other in the file from one a player
    /// can begin with on. `None` where any of them is not understood to its end, and
    /// all are to be left as they are.
    pub fn shrink(&self, room: &mut Room, pictures: &[&[u8]]) -> Option<Vec<Vec<u8>>> {
        run::shrink((&self.sets, &self.tools), room, pictures)
    }
}
