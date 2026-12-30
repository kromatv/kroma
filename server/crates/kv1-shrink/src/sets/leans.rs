use crate::bits::Bits;

const MOST: u32 = 17;
const FARTHEST: u32 = 1 << 15;

/// A picture another may lean on.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) struct Lean {
    /// How much later it is shown than the one that leans on it.
    pub(crate) after: i32,
    /// Whether this very picture is drawn from it, and not only later ones.
    pub(crate) is_drawn_from: bool,
}

/// Reads the pictures one leans on, those shown before it and then those shown after,
/// from the nearest on each side to the farthest. `sets` are those read before, and
/// a set told by a slice may be told by how it differs from any of them.
pub(crate) fn leans(bits: &mut Bits, sets: &[Vec<Lean>], is_of_slice: bool) -> Vec<Lean> {
    if !sets.is_empty() && bits.is_set() {
        return told_by_another(bits, sets, is_of_slice);
    }
    let [before, after] = [(); 2].map(|()| bits.small(MOST));
    let mut all = Vec::new();
    for (count, side) in [(before, -1), (after, 1)] {
        let mut at = 0;
        for _ in 0..count {
            at += side * (bits.small(FARTHEST) as i32 + 1);
            all.push(Lean {
                after: at,
                is_drawn_from: bits.is_set(),
            });
        }
    }
    all
}

fn told_by_another(bits: &mut Bits, sets: &[Vec<Lean>], is_of_slice: bool) -> Vec<Lean> {
    let back = if is_of_slice {
        bits.small(sets.len() as u32) as usize
    } else {
        0
    };
    let is_earlier = bits.is_set();
    let apart = bits.small(FARTHEST) as i32 + 1;
    let apart = if is_earlier { -apart } else { apart };
    let itself = Lean {
        after: 0,
        is_drawn_from: true,
    };
    let mut all = Vec::new();
    for lean in sets[sets.len() - 1 - back].iter().chain([&itself]) {
        let is_drawn_from = bits.is_set();
        let is_kept = is_drawn_from || bits.is_set();
        let after = lean.after + apart;
        all.extend((is_kept && after != 0).then_some(Lean {
            after,
            is_drawn_from,
        }));
    }
    all.sort_by_key(|lean| (lean.after > 0, lean.after.abs()));
    all
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::bits::Written;

    fn set(each: &[(i32, bool)]) -> Vec<Lean> {
        let lean = |(after, is_drawn_from): &(i32, bool)| Lean {
            after: *after,
            is_drawn_from: *is_drawn_from,
        };
        each.iter().map(lean).collect()
    }

    #[test]
    fn a_set_is_told_from_the_nearest_picture_on_each_side() {
        let mut written = Written::default();
        [2, 1].into_iter().for_each(|count| written.small(count));
        for (apart, is_drawn_from) in [(0, true), (3, false), (1, true)] {
            written.small(apart);
            written.bit(is_drawn_from);
        }

        let read = leans(&mut Bits::of(&written.end()), &[], false);

        assert_eq!(read, set(&[(-1, true), (-5, false), (2, true)]));
    }

    #[test]
    fn a_set_of_the_film_is_told_by_how_it_differs_from_the_one_before_it() {
        let sets = [set(&[(-4, true)]), set(&[(-9, true)])];
        let mut written = Written::default();
        written.bit(true);
        written.bit(false);
        written.small(0);
        [true, true].into_iter().for_each(|bit| written.bit(bit));

        let read = leans(&mut Bits::of(&written.end()), &sets, false);

        assert_eq!(read, set(&[(-8, true), (1, true)]));
    }

    #[test]
    fn a_set_is_told_by_how_it_differs_from_another() {
        let sets = [set(&[(-4, true), (4, true)]), set(&[(-9, true)])];
        let mut written = Written::default();
        written.bit(true);
        written.small(1);
        written.bit(true);
        written.small(1);
        [true, false, false, false, true]
            .into_iter()
            .for_each(|bit| written.bit(bit));

        let read = leans(&mut Bits::of(&written.end()), &sets, true);

        assert_eq!(read, set(&[(-2, false), (-6, true)]));
    }
}
