use super::energy::FINEST;
use super::shape::Shape;
use super::sharing::{BIT, Sharing};
use super::tables::{BANDS, WIDTHS};
use super::wanted::Wanted;
use crate::opus::range::Packed;

/// How the bits of a frame are shared among its bands.
pub(super) struct Allocation {
    /// For the shape of a band, in eighths of a bit.
    pub(super) shapes: [i32; BANDS],
    /// For how loud it is.
    pub(super) fine: [i32; BANDS],
    /// Whether it gets one of the bits left over after the others only.
    pub(super) is_last: [bool; BANDS],
    /// What is still to give.
    pub(super) balance: i32,
    /// The bands from here on have no shape.
    pub(super) coded: usize,
    /// The bands from here on have one for both channels.
    pub(super) shared: usize,
    /// Whether the other bands have one for each channel, not a middle and a side.
    pub(super) is_apart: bool,
}

impl Allocation {
    /// Shares `total` eighths of a bit.
    pub(super) fn read(
        packed: &mut Packed,
        (shape, wanted): (&Shape, &Wanted),
        total: i32,
    ) -> Self {
        let mut sharing = Sharing::new((shape, wanted), total.max(0));
        let mut shapes = sharing.shares();
        let coded = sharing.skip(packed, &mut shapes);
        let (shared, is_apart) = sharing.channels(packed, coded);
        sharing.give_rest(&mut shapes, coded);
        let mut allocation = Self {
            shapes,
            fine: [0; BANDS],
            is_last: [false; BANDS],
            balance: 0,
            coded,
            shared,
            is_apart,
        };
        allocation.set_loudness_apart(shape, wanted);
        allocation
    }

    // Takes what each band spends on its loudness out of its share.
    fn set_loudness_apart(&mut self, shape: &Shape, wanted: &Wanted) {
        let channels = shape.channels as i32;
        for band in shape.bands.start..self.coded {
            let share = self.shapes[band] + self.balance;
            let lines = shape.width(band) << shape.size;
            let most = [channels * BIT, wanted.most[band]][usize::from(lines > 1)];
            let over = (share - most).max(0);
            let share = share - over;
            let (fine, is_last) = match lines {
                1 => (0, true),
                _ => self.loudness(shape, band, share),
            };
            let more = (over / (channels * BIT)).min(FINEST - fine);
            let spent = more * channels * BIT;
            self.fine[band] = fine + more;
            self.is_last[band] = match over {
                0 => is_last,
                _ => spent >= over - self.balance,
            };
            self.shapes[band] = share - channels * fine * BIT;
            self.balance = over - spent;
        }
        for band in self.coded..shape.bands.end {
            self.fine[band] = std::mem::take(&mut self.shapes[band]) / (channels * BIT);
            self.is_last[band] = self.fine[band] < 1;
        }
    }

    fn loudness(&self, shape: &Shape, band: usize, share: i32) -> (i32, bool) {
        const OFFSET: i32 = 21;
        let channels = shape.channels as i32;
        let lines = shape.width(band) << shape.size;
        let has_angle = channels == 2 && lines > 2 && !self.is_apart && band < self.shared;
        let parts = channels * lines + i32::from(has_angle);
        let wide = parts * (WIDTHS[band] + BIT * shape.size as i32);
        let mut with = share + (wide >> 1) - parts * OFFSET;
        if lines == 2 {
            with += (parts * BIT) >> 2;
        }
        if with < 2 * parts * BIT {
            with += wide >> 2;
        } else if with < 3 * parts * BIT {
            with += wide >> 3;
        }
        let fine = (with + ((parts * BIT) >> 1)).max(0) / (parts * BIT);
        let fine = fine.min(share / BIT / channels).min(FINEST);
        (fine, fine * parts * BIT >= with)
    }
}
