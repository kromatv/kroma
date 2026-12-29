/// Red, green, blue, and how much of it covers the film.
pub(super) type Colour = [u8; 4];

const MOST_PIXELS: usize = 4096 * 2304;

/// A picture of at most 256 colours.
#[derive(Clone, Debug, PartialEq, Eq)]
pub(super) struct Bitmap {
    width: usize,
    pub(super) pixels: Vec<u8>,
    pub(super) colours: Vec<Colour>,
}

impl Bitmap {
    /// One of the first colour everywhere. `None` for a size no subtitle has.
    pub(super) fn new((width, height): (u16, u16), colours: Vec<Colour>) -> Option<Self> {
        let pixels = usize::from(width) * usize::from(height);
        let is_one = (1..=MOST_PIXELS).contains(&pixels) && !colours.is_empty();
        is_one.then(|| Self {
            width: width.into(),
            pixels: vec![0; pixels],
            colours,
        })
    }

    pub(super) fn size(&self) -> (u16, u16) {
        let height = self.pixels.len() / self.width;
        (self.width as u16, height as u16)
    }

    pub(super) fn rows(&self) -> impl Iterator<Item = &[u8]> {
        self.pixels.chunks_exact(self.width)
    }

    /// Row `y`, empty past the last one.
    pub(super) fn row(&mut self, y: usize) -> &mut [u8] {
        let from = y.saturating_mul(self.width);
        self.pixels
            .get_mut(from..from.saturating_add(self.width))
            .unwrap_or_default()
    }

    /// The part that begins at `[left, top]` and is `[width, height]` large.
    pub(super) fn cropped(&self, [left, top, width, height]: [u16; 4]) -> Option<Self> {
        let [left, top, width, height] = [left, top, width, height].map(usize::from);
        let until = self.width.min(left + width);
        let rows = self.rows().skip(top).take(height);
        let pixels: Vec<u8> = rows
            .flat_map(|row| row.get(left..until).unwrap_or_default())
            .copied()
            .collect();
        let is_one = !pixels.is_empty();
        is_one.then(|| Self {
            width: until - left,
            pixels,
            colours: self.colours.clone(),
        })
    }

    fn is_seen(&self, pixel: u8) -> bool {
        self.colours
            .get(usize::from(pixel))
            .is_some_and(|[.., cover]| *cover > 0)
    }

    /// The part of it something is seen in, and where that begins.
    pub(super) fn trimmed(&self) -> Option<((u16, u16), Self)> {
        let seen: Vec<bool> = (0..=u8::MAX).map(|pixel| self.is_seen(pixel)).collect();
        let is_seen = |pixel: &u8| seen[usize::from(*pixel)];
        let filled = |row: &[u8]| {
            Some((
                row.iter().position(is_seen)?,
                row.iter().rposition(is_seen)?,
            ))
        };
        let filled: Vec<(usize, (usize, usize))> = self
            .rows()
            .enumerate()
            .filter_map(|(y, row)| Some((y, filled(row)?)))
            .collect();
        let (top, bottom) = (filled.first()?.0, filled.last()?.0);
        let left = filled.iter().map(|(_, (left, _))| *left).min()?;
        let right = filled.iter().map(|(_, (_, right))| *right).max()?;
        let rows = self.rows().skip(top).take(bottom - top + 1);
        let pixels = rows.flat_map(|row| &row[left..=right]).copied().collect();
        let kept = Self {
            width: right - left + 1,
            pixels,
            colours: self.colours.clone(),
        };
        Some(((left as u16, top as u16), kept))
    }
}

#[cfg(test)]
mod tests;
