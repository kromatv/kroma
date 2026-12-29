use super::shape::Shape;
use super::tables::{BANDS, EDGES, SHARES};
use super::wanted::Wanted;
use crate::opus::range::Packed;

/// The smallest share is an eighth of a bit.
pub(super) const BIT: i32 = 8;
const STEPS: i32 = 64;
// What it costs to say one of so many bands, in eighths of a bit.
const LOGS: [i32; BANDS + 1] = [
    0, 8, 13, 16, 19, 21, 23, 24, 26, 27, 28, 29, 30, 31, 32, 32, 33, 34, 34, 35, 36, 36,
];

/// What is kept back for what a frame may say of its bands.
struct Kept {
    skipping: i32,
    sharing: i32,
    parting: i32,
}

/// The bits of a frame while they are shared.
pub(super) struct Sharing<'a> {
    shape: &'a Shape,
    wanted: &'a Wanted,
    total: i32,
    given: i32,
    /// The least a band takes, below which it only gets its loudness.
    least: [i32; BANDS],
    kept: Kept,
}

impl Kept {
    fn of(shape: &Shape, total: i32) -> Self {
        let skipping = if total >= BIT { BIT } else { 0 };
        let mut kept = Self {
            skipping,
            sharing: 0,
            parting: 0,
        };
        let left = total - skipping - LOGS[shape.bands.len()];
        if shape.channels == 2 && left >= 0 {
            kept.sharing = LOGS[shape.bands.len()];
            kept.parting = if left >= BIT { BIT } else { 0 };
        }
        kept
    }
}

impl<'a> Sharing<'a> {
    /// Of `total` eighths of a bit.
    pub(super) fn new((shape, wanted): (&'a Shape, &'a Wanted), total: i32) -> Self {
        let kept = Kept::of(shape, total);
        let floor = shape.channels as i32 * BIT;
        let least = |band: usize| ((((3 * shape.width(band)) << shape.size) * BIT) >> 4).max(floor);
        Self {
            shape,
            wanted,
            total: total - kept.skipping - kept.sharing - kept.parting,
            given: 0,
            least: std::array::from_fn(least),
            kept,
        }
    }

    /// What each band gets before any is left out.
    pub(super) fn shares(&self) -> [i32; BANDS] {
        let (low, more) = self.nearest_shares();
        self.between(&low, &more)
    }

    fn floor(&self) -> i32 {
        self.shape.channels as i32 * BIT
    }

    // What `band` gets where every one gets what `share` says. A band below its
    // least only gets its loudness, but not below one that has more.
    fn given(&self, share: impl Fn(usize) -> i32) -> [i32; BANDS] {
        let mut given = [0; BANDS];
        let mut has_more = false;
        for band in self.shape.bands.clone().rev() {
            let share = share(band);
            has_more |= share >= self.least[band];
            given[band] = match has_more {
                true => share.min(self.wanted.most[band]),
                false if share >= self.floor() => self.floor(),
                false => 0,
            };
        }
        given
    }

    fn is_too_much(&self, share: impl Fn(usize) -> i32) -> bool {
        self.given(share).iter().sum::<i32>() > self.total
    }

    // What the row at `at` of the shares gives a band, or the most it can use
    // above the last row.
    fn tilted(&self, at: usize, band: usize) -> i32 {
        let size = self.shape.size;
        let width = self.shape.width(band);
        let lines = self.shape.channels as i32 * width;
        let share = match SHARES.get(at) {
            Some(shares) => ((lines * i32::from(shares[band])) << size) >> 2,
            None => self.wanted.most[band],
        };
        if share == 0 {
            return 0;
        }
        let above = (self.shape.bands.end - band - 1) as i32;
        let tilt = self.wanted.tilt - 5 - size as i32;
        let alone = i32::from(width << size == 1) * self.floor();
        (share + ((lines * tilt * above * (BIT << size)) >> 6) - alone).max(0)
    }

    // The last row of shares that fits, and how much more the next one gives.
    fn nearest_shares(&self) -> ([i32; BANDS], [i32; BANDS]) {
        let boosts = &self.wanted.boosts;
        let (mut low, mut high) = (1, SHARES.len() - 1);
        while low <= high {
            let middle = (low + high) / 2;
            if self.is_too_much(|band| self.tilted(middle, band) + boosts[band]) {
                high = middle - 1;
            } else {
                low = middle + 1;
            }
        }
        let mut shares = ([0; BANDS], [0; BANDS]);
        for band in self.shape.bands.clone() {
            shares.0[band] = match low {
                1 => 0,
                _ => self.tilted(low - 1, band) + boosts[band],
            };
            shares.1[band] = (self.tilted(low, band) + boosts[band] - shares.0[band]).max(0);
        }
        shares
    }

    fn between(&self, low: &[i32; BANDS], more: &[i32; BANDS]) -> [i32; BANDS] {
        let share = |step: i32| move |band: usize| low[band] + ((step * more[band]) >> 6);
        let (mut fits, mut above) = (0, STEPS);
        while above - fits > 1 {
            let middle = (fits + above) / 2;
            if self.is_too_much(share(middle)) {
                above = middle;
            } else {
                fits = middle;
            }
        }
        self.given(share(fits))
    }

    /// Leaves out the last bands that the frame says have no shape, and says where
    /// the others end.
    pub(super) fn skip(&mut self, packed: &mut Packed, shares: &mut [i32; BANDS]) -> usize {
        let first = self.shape.bands.start;
        let is_boosted = |band: &usize| self.wanted.boosts[*band] > 0;
        let last = self.shape.bands.clone().rfind(is_boosted).unwrap_or(first);
        self.given = shares.iter().sum();
        let mut coded = self.shape.bands.end;
        while coded - 1 > last {
            let band = coded - 1;
            let mut share = shares[band] + self.rest(coded, band);
            if share >= self.least[band].max(self.floor() + BIT) {
                if packed.bit(1) {
                    return coded;
                }
                self.given += BIT;
                share -= BIT;
            }
            self.given -= shares[band] + self.kept.sharing;
            if self.kept.sharing > 0 {
                self.kept.sharing = LOGS[band - first];
            }
            shares[band] = match share >= self.floor() {
                true => self.floor(),
                false => 0,
            };
            self.given += self.kept.sharing + shares[band];
            coded = band;
        }
        self.total += self.kept.skipping;
        coded
    }

    // What the last of the bands up to `coded` gets of what is not given.
    fn rest(&self, coded: usize, band: usize) -> i32 {
        let (all, before) = (self.width_to(coded), self.width_to(band));
        let left = self.total - self.given;
        let each = left / all;
        each * (all - before) + (left - each * all - before).max(0)
    }

    fn width_to(&self, band: usize) -> i32 {
        (EDGES[band] - EDGES[self.shape.bands.start]) as i32
    }

    /// Gives what is left to the bands that are not left out, by how wide they are.
    pub(super) fn give_rest(&self, shares: &mut [i32; BANDS], coded: usize) {
        let all = self.width_to(coded);
        let left = self.total - self.given;
        let each = left / all;
        let mut left = left - each * all;
        let first = self.shape.bands.start;
        for (band, share) in (first..).zip(&mut shares[first..coded]) {
            let width = self.shape.width(band);
            let more = left.min(width);
            *share += each * width + more;
            left -= more;
        }
    }

    /// From which band on both channels have one shape, and whether the others have
    /// one for each channel.
    pub(super) fn channels(&mut self, packed: &mut Packed, coded: usize) -> (usize, bool) {
        let first = self.shape.bands.start;
        let shared = match self.kept.sharing {
            0 => 0,
            _ => first + packed.below((coded + 1 - first) as u32) as usize,
        };
        if shared <= first {
            self.total += self.kept.parting;
            self.kept.parting = 0;
        }
        (shared, self.kept.parting > 0 && packed.bit(1))
    }
}
