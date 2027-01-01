use crate::bits::Bits;

const LOW_COMPLEXITY: u32 = 2;
/// The kinds that say first that there are high notes, the second that one channel may be
/// told to be two.
const WITH_HIGHS: u32 = 5;
const WIDE: u32 = 29;

/// What a decoder is given first of a track that is read here.
pub(super) struct Config {
    /// That of what is heard, high notes and all.
    pub(super) rate: u32,
    pub(super) is_listed: bool,
    /// Whether the high notes are told apart. Nothing may say so but the samples.
    pub(super) has_highs: bool,
}

// The rates by the numbers they go by, from the number `FIRST` on.
const FIRST: u32 = 3;
const RATES: [u32; 2] = [48_000, 44_100];
/// How much higher the number of half a rate is.
const HALF: u32 = 3;

impl Config {
    pub(super) fn of(config: &[u8]) -> Option<Self> {
        let mut told = Bits::at(config, 0);
        let (first, number, channels) = (told.take(5), told.take(4), told.take(4));
        let is_told = [WITH_HIGHS, WIDE].contains(&first);
        let kind = if is_told {
            told.skip(4);
            told.take(5)
        } else {
            first
        };
        let (rate, has_highs) = heard(number)?;
        let is_shorter = told.flag();
        let is_right = !is_told || (has_highs && channels != 0);
        let is_read = kind == LOW_COMPLEXITY && !is_shorter && is_right;
        is_read.then_some(Self {
            rate,
            is_listed: channels == 0,
            has_highs,
        })
    }
}

// The rate that goes by `number`, or twice that where the high notes are told apart.
fn heard(number: u32) -> Option<(u32, bool)> {
    let has_highs = number >= FIRST + HALF;
    let first = if has_highs { FIRST + HALF } else { FIRST };
    let rate = RATES.get(number.checked_sub(first)? as usize)?;
    Some((*rate, has_highs))
}
