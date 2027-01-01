use crate::bits::Bits;

const LONGEST: usize = 20;
/// How many bits tell most codes at once.
const NEAR: usize = 9;

/// How long a code is, and its place in the table of the standard.
#[derive(Clone, Copy)]
struct Code {
    width: u8,
    place: u16,
}

/// A table of codes, by what the bits ahead begin with.
pub(in crate::aac) struct Codes {
    /// The code that the next few bits begin with, where it is no longer than they are.
    near: Vec<Option<Code>>,
    /// All of them in their order, each as the first of the numbers that begin with it.
    from: Vec<u32>,
    held: Vec<Code>,
}

impl Codes {
    pub(in crate::aac) fn of(codes: &[(u8, u32)]) -> Self {
        let mut all: Vec<(u32, Code)> = (0..)
            .zip(codes)
            .map(|(place, (width, code))| {
                let from = code << (LONGEST - usize::from(*width));
                (
                    from,
                    Code {
                        width: *width,
                        place,
                    },
                )
            })
            .collect();
        all.sort_unstable_by_key(|(from, _)| *from);
        let (from, held): (Vec<_>, Vec<_>) = all.into_iter().unzip();
        let near = (0..1 << NEAR).map(|ahead| at_once(&from, &held, ahead));
        Self {
            near: near.collect(),
            from,
            held,
        }
    }

    /// The place in its table of the code that comes next.
    #[inline(always)]
    pub(in crate::aac) fn next(&self, bits: &mut Bits<'_>) -> usize {
        let ahead = bits.peek(LONGEST);
        let near = self.near[(ahead >> (LONGEST - NEAR)) as usize];
        let code = near.unwrap_or_else(|| begun(&self.from, &self.held, ahead));
        bits.skip(code.width.into());
        code.place.into()
    }
}

// The code that `ahead` begins with.
fn begun(from: &[u32], held: &[Code], ahead: u32) -> Code {
    let after = from.partition_point(|from| *from <= ahead);
    held[after - 1]
}

// The same where the next few bits tell it.
fn at_once(from: &[u32], held: &[Code], near: u32) -> Option<Code> {
    let code = begun(from, held, near << (LONGEST - NEAR));
    (usize::from(code.width) <= NEAR).then_some(code)
}
