#![doc = include_str!("../README.md")]

mod bits;
mod coarser;
mod code;
mod draw;
mod edges;
mod exact;
mod h264;
mod known;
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
mod shelf;
mod slice;
mod tree;
mod units;
mod vectors;

use run::Tools;
use sets::Sets;

/// Makes the pictures of one film smaller.
pub struct Shrinker {
    way: Way,
    record: Vec<u8>,
}

/// What a run is worked on with, which the next one takes over.
#[derive(Default)]
pub struct Room {
    h264: h264::Room,
    h265: run::Room,
}

/// How much work goes into a run of pictures.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Effort {
    /// The colors stay as the film has them.
    Less,
    /// Those of an H.265 film become smaller too, which is a quarter more work.
    More,
}

enum Way {
    H264(h264::Shrinker),
    H265(Sets, Box<Tools>),
}

impl Shrinker {
    /// For the film whose file holds `record`, an `AVCDecoderConfigurationRecord`.
    /// `None` where its pictures may be coded in a way that is not known here.
    pub fn of_h264(record: &[u8]) -> Option<Self> {
        let (shrinker, record) = h264::Shrinker::new(record)?;
        let way = Way::H264(shrinker);
        Some(Self { way, record })
    }

    /// For the film whose file holds `record`, an `HEVCDecoderConfigurationRecord`.
    /// `None` where its pictures may be coded in a way that is not known here.
    pub fn of_h265(record: &[u8]) -> Option<Self> {
        let (sets, record) = Sets::read(record)?;
        let way = Way::H265(sets, Box::new(Tools::new()));
        Some(Self { way, record })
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
        match &self.way {
            Way::H264(shrinker) => shrinker.knows(pictures),
            Way::H265(sets, _) => run::is_known(sets, pictures),
        }
    }

    /// Makes `pictures` smaller, which follow each other in the file from one a player
    /// can begin with on. `None` where any of them is not understood to its end, and
    /// all are to be left as they are.
    pub fn shrink(
        &self,
        (room, effort): (&mut Room, Effort),
        pictures: &[&[u8]],
    ) -> Option<Vec<Vec<u8>>> {
        match &self.way {
            Way::H264(shrinker) => shrinker.shrink(&mut room.h264, pictures),
            Way::H265(sets, tools) => {
                let by = run::By { tools, effort };
                run::shrink((sets, by), &mut room.h265, pictures)
            }
        }
    }
}
