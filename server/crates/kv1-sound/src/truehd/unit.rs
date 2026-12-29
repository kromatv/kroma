use crate::bits::Bits;

const HEAD: usize = 4;
const CHECK: usize = 2;

/// What a unit says of the whole stream, now and then.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(super) struct Sync {
    pub(super) rate: u32,
    /// How many samples a unit lasts.
    pub(super) lasting: u32,
    /// Which channels there are in a room of six, and in one of eight.
    pub(super) rooms: [u32; 2],
    pub(super) layers: usize,
    /// How many bytes it takes.
    size: usize,
}

/// One moment of sound: 40 samples of it at the usual rate.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(super) struct Unit<'a> {
    pub(super) sync: Option<Sync>,
    /// The layer that needs no other, and the one that adds to it.
    pub(super) layers: [Option<&'a [u8]>; 2],
}

impl Sync {
    fn read(bytes: &[u8]) -> Option<Self> {
        const SYNC: u32 = 0xF872_6FBA;
        const LAYERS: usize = 16;
        const MORE: usize = 25;
        let mut bits = Bits::at(bytes, 0);
        if bits.take(32) != SYNC {
            return None;
        }
        let (family, times) = (bits.take(1) as usize, bits.take(3));
        bits.skip(8);
        let six = bits.take(5);
        bits.skip(2);
        let eight = bits.take(13);
        let more = match bytes.get(MORE..)? {
            [last, words, ..] if last & 1 == 1 => 2 + 2 * usize::from(words >> 4),
            _ => 0,
        };
        (times < 3).then_some(Self {
            rate: [48_000, 44_100][family] << times,
            lasting: 40 << times,
            rooms: [six, eight],
            layers: usize::from(bytes[LAYERS] >> 4),
            size: 28 + more,
        })
    }
}

impl<'a> Unit<'a> {
    /// Reads a unit of a stream of so many `layers`, where it does not say itself
    /// how many. `None` for what is damaged.
    pub(super) fn read(bytes: &'a [u8], layers: usize) -> Option<Self> {
        let words = Bits::at(bytes, 4).take(12) as usize;
        let bytes = bytes.get(..2 * words)?;
        let sync = Sync::read(bytes.get(HEAD..)?);
        let layers = sync.map_or(layers, |sync| sync.layers);
        let from = HEAD + sync.map_or(0, |sync| sync.size);
        let (size, places) = places(bytes.get(from..)?, layers)?;
        let (told, rest) = bytes[from..].split_at(size);
        let parity = bytes[..HEAD].iter().chain(told);
        let parity = parity.fold(0, |parity, byte| parity ^ byte);
        if (parity >> 4 ^ parity) & 0xF != 0xF {
            return None;
        }
        let layer = |place: Option<Place>| place.and_then(|place| place.layer(rest));
        Some(Self {
            sync,
            layers: places.map(layer),
        })
    }
}

#[derive(Clone, Copy)]
struct Place {
    from: usize,
    end: usize,
    is_checked: bool,
}

impl Place {
    fn layer(self, layers: &[u8]) -> Option<&[u8]> {
        let layer = layers.get(self.from..self.end)?;
        if self.is_checked {
            checked(layer)
        } else {
            Some(layer)
        }
    }
}

// How many bytes say where each layer is, and what they say of the first two.
fn places(bytes: &[u8], layers: usize) -> Option<(usize, [Option<Place>; 2])> {
    let mut bits = Bits::at(bytes, 0);
    let mut places = [None; 2];
    let mut from = 0;
    for nth in 0..layers {
        let has_more = bits.flag();
        bits.skip(1);
        let is_checked = bits.flag();
        bits.skip(1);
        let end = 2 * bits.take(12) as usize;
        bits.skip(if has_more { 16 } else { 0 });
        if let Some(place) = places.get_mut(nth) {
            *place = Some(Place {
                from,
                end,
                is_checked,
            });
        }
        from = end;
    }
    let size = bits.passed() / 8;
    (size <= bytes.len()).then_some((size, places))
}

// What comes before the two checks a layer ends with, if both are right.
fn checked(layer: &[u8]) -> Option<&[u8]> {
    const EVEN: u8 = 0xA9;
    let (held, [parity, check]) = layer.split_last_chunk::<CHECK>()?;
    let (last, rest) = held.split_last()?;
    let sum = held.iter().fold(EVEN, |sum, byte| sum ^ byte);
    let told = rest
        .iter()
        .fold(0x3C, |told, byte| AFTER[usize::from(told ^ byte)])
        ^ last;
    (sum == *parity && told == *check).then_some(held)
}

static AFTER: [u8; 256] = {
    let mut table = [0; 256];
    let mut check = 0;
    while check < table.len() {
        table[check] = after(0x63, check as u8);
        check += 1;
    }
    table
};

/// What eight more bits make of a check.
pub(super) const fn after(polynomial: u8, mut check: u8) -> u8 {
    let mut bit = 0;
    while bit < 8 {
        check = (check << 1) ^ ((check >> 7) * polynomial);
        bit += 1;
    }
    check
}

#[cfg(test)]
mod tests;
