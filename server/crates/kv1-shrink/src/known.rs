//! What a film's file says its pictures are decoded by.

use crate::bits::Bits;

/// Every way the pictures of a film are decoded, by its number.
#[derive(Debug)]
pub(crate) struct Known<W> {
    width: usize,
    ways: Vec<(u32, W)>,
    units: Vec<Vec<u8>>,
}

impl<W> Known<W> {
    /// For a file in which so many bytes tell the length of a unit, and which holds these
    /// beside its pictures.
    pub(crate) fn new<'a>(width: usize, units: impl Iterator<Item = &'a [u8]>) -> Self {
        Self {
            width,
            ways: Vec::new(),
            units: units.map(<[u8]>::to_vec).collect(),
        }
    }

    pub(crate) fn learn(&mut self, number: u32, way: W) {
        self.ways.push((number, way));
    }

    /// How many bytes tell the length of a unit.
    pub(crate) fn width(&self) -> usize {
        self.width
    }

    /// The way number `number`.
    pub(crate) fn way(&self, number: u32) -> Option<&W> {
        let mut ways = self.ways.iter();
        ways.find(|(of, _)| *of == number).map(|(_, way)| way)
    }

    /// Whether `unit`, which came along with a picture, says nothing new.
    pub(crate) fn holds(&self, unit: &[u8]) -> bool {
        self.units.iter().any(|held| held == unit)
    }
}

/// Some units, and what comes after them.
pub(crate) type Listed<'a> = (Vec<&'a [u8]>, &'a [u8]);

/// The `count` units a record goes on with. `None` where it ends before.
pub(crate) fn units_of(count: usize, mut rest: &[u8]) -> Option<Listed<'_>> {
    let mut units = Vec::new();
    for _ in 0..count {
        let (len, after) = rest.split_first_chunk()?;
        let (unit, after) = after.split_at_checked(u16::from_be_bytes(*len).into())?;
        units.push(unit);
        rest = after;
    }
    Some((units, rest))
}

/// Adds a unit to a record.
pub(crate) fn write_unit(record: &mut Vec<u8>, unit: &[u8]) {
    record.extend((unit.len() as u16).to_be_bytes());
    record.extend_from_slice(unit);
}

/// So many numbers for each of the sets that are `told`, the first of `all` that none of them
/// has. `None` where two of them have the same, or too few are left.
pub(crate) fn free<const EACH: usize>(
    told: &[Vec<u8>],
    all: impl Iterator<Item = u32>,
) -> Option<Vec<[u32; EACH]>> {
    let used = told.iter();
    let used: Vec<u32> = used.map(|says| Bits::of(says).small(u32::MAX)).collect();
    if (1..used.len()).any(|at| used[..at].contains(&used[at])) {
        return None;
    }
    let free: Vec<u32> = all
        .filter(|number| !used.contains(number))
        .take(told.len() * EACH)
        .collect();
    let free = free.as_chunks().0;
    (free.len() == told.len()).then(|| free.to_vec())
}

#[cfg(test)]
mod tests {
    use super::*;

    const FIRST: u8 = 0b1000_0000;
    const SECOND: u8 = 0b0100_0000;

    #[test]
    fn a_free_number_is_found_for_each_set() {
        let told = [vec![FIRST; 9], vec![SECOND; 9]];

        assert_eq!(free(&told, 0..4), Some(vec![[2], [3]]));
        assert_eq!(free(&told, (0..6).rev()), Some(vec![[5, 4], [3, 2]]));
        assert_eq!(free::<1>(&told, 0..3), None);
        assert_eq!(free::<2>(&told, 0..5), None);
    }

    #[test]
    fn two_sets_of_one_number_are_refused() {
        assert_eq!(free::<1>(&[vec![FIRST; 9], vec![FIRST; 9]], 0..4), None);
    }
}
