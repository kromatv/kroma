use crate::aac::tables::{LONG_BANDS, LOW_LONG_BANDS, LOW_SHORT_BANDS, SHORT_BANDS};

/// Where the bands of a track are, which goes by its rate.
#[derive(Debug, PartialEq, Eq)]
pub(super) struct Ruler {
    pub(super) long: &'static [u16],
    pub(super) short: &'static [u16],
    /// The band from which on no noise is shaped.
    pub(super) highest: usize,
}

static OF_48_000: Ruler = Ruler {
    long: &LONG_BANDS,
    short: &SHORT_BANDS,
    highest: 40,
};
static OF_44_100: Ruler = Ruler {
    highest: 42,
    ..OF_48_000
};
static OF_HALF: Ruler = Ruler {
    long: &LOW_LONG_BANDS,
    short: &LOW_SHORT_BANDS,
    highest: 46,
};

impl Ruler {
    /// That of a track of so many samples a second, or of twice as many with its high notes.
    pub(super) fn of(rate: u32, has_highs: bool) -> &'static Self {
        match (has_highs, rate) {
            (true, _) => &OF_HALF,
            (false, 44_100) => &OF_44_100,
            _ => &OF_48_000,
        }
    }
}
