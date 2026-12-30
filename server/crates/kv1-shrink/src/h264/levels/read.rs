use super::shape::{FORESEEN, Seen, Shape};
use super::{Levels, Which};
use crate::code::{Code, Reader, States};

type Coding<'a, 'b> = (&'a mut Code<'b>, &'a mut States);

/// Reads the levels of a block to the end of `levels`.
#[inline(never)]
pub(super) fn read(reader: &mut Reader, shape: &Shape, levels: &mut Levels) -> Which {
    let mut code = reader.code;
    let states = &mut reader.states;
    let (places, each) = levels.room();
    let count = read_places((&mut code, states), shape, places);
    let mut seen = Seen::default();
    for level in each[..count].iter_mut().rev() {
        let size = size((&mut code, states), seen.states(shape));
        seen.learn(size > 1);
        let size = size.min(i16::MAX as u32) as i16;
        *level = if code.bit() { -size } else { size };
    }
    reader.code = code;
    levels.take(count)
}

/// Finds the places that hold levels, and answers how many there are.
#[inline(always)]
fn read_places((code, states): Coding, shape: &Shape, places: &mut [u8; 64]) -> usize {
    let mut count = 0;
    for at in shape.first..shape.last {
        let [is_level, is_last] = shape.at(at);
        if code.flag(states, is_level) {
            places[count & 63] = at as u8;
            count += 1;
            if code.flag(states, is_last) {
                return count;
            }
        }
    }
    places[count & 63] = shape.last as u8;
    count + 1
}

#[inline(always)]
fn size((code, states): Coding, [is_more, by]: [usize; 2]) -> u32 {
    if !code.flag(states, is_more) {
        return 1;
    }
    let mut size = 2;
    while code.flag(states, by) {
        size += 1;
        if size > FORESEEN {
            return size + rest(code);
        }
    }
    size
}

#[cold]
fn rest(code: &mut Code) -> u32 {
    const LONGEST: u32 = 16;
    let mut width = 0;
    let mut rest = 0;
    while width < LONGEST && code.bit() {
        rest += 1 << width;
        width += 1;
    }
    rest + code.plain(width)
}
