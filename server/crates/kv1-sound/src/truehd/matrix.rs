use super::MOST;
use super::restart::Restart;
use crate::bits::Bits;

const ONE: usize = 14;

/// Mixes the channels of a layer into one of them.
#[derive(Clone, Debug, PartialEq, Eq)]
pub(super) struct Matrix {
    into: usize,
    /// Whether the lowest bit of each sample is held apart.
    pub(super) has_low_bits: bool,
    much: [i32; MOST],
}

impl Matrix {
    pub(super) fn read(bits: &mut Bits<'_>, restart: &Restart) -> Option<Self> {
        let (into, places) = (bits.take(4) as usize, bits.take(4) as usize);
        let has_low_bits = bits.flag();
        if into > restart.mixed || places > ONE {
            return None;
        }
        let mut much = [0; MOST];
        let noise = if restart.has_noise_channels { 2 } else { 0 };
        for much in &mut much[..=restart.mixed + noise] {
            if bits.flag() {
                *much = bits.signed(places + 2) << (ONE - places);
            }
        }
        bits.skip(if restart.has_noise_channels { 0 } else { 4 });
        Some(Self {
            into,
            has_low_bits,
            much,
        })
    }

    /// Mixes `rows`, which say what each channel is made of, as it does the channels.
    pub(super) fn combine(&self, rows: &mut [[f64; MOST]; MOST]) {
        let mut sum = [0.0; MOST];
        for (row, much) in rows.iter().zip(self.much) {
            let much = f64::from(much) / f64::from(1 << ONE);
            for (sum, share) in sum.iter_mut().zip(row) {
                *sum += much * share;
            }
        }
        rows[self.into] = sum;
    }

    /// Mixes `channels`, all as long, and adds the low bits that were held apart.
    /// As many of the lowest bits of what comes out are left out as `unused` says of
    /// each channel.
    pub(super) fn mix(&self, channels: &mut [Vec<i32>], (unused, low): (&[u32; MOST], &[i32])) {
        let lasting = channels.first().map_or(0, Vec::len);
        let mut sums = vec![0i64; lasting];
        for (channel, much) in channels
            .iter()
            .zip(self.much)
            .filter(|(_, much)| *much != 0)
        {
            for (sum, sample) in sums.iter_mut().zip(channel) {
                *sum += i64::from(*sample) * i64::from(much);
            }
        }
        for ((sample, sum), low) in channels[self.into].iter_mut().zip(sums).zip(low) {
            *sample = ((sum >> ONE) as i32 & -1 << unused[self.into]) + low;
        }
    }
}

#[cfg(test)]
mod tests;
