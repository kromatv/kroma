use super::{Around, Walk};
use crate::levels::LevelCoder;

const IS_TAKEN: u8 = 0;
const HAS_ANY: u8 = 1;

/// What is added to the samples of a tree: nothing, a number for each of four bands,
/// or one for each kind of edge.
const BANDS: u32 = 1;

impl<C: LevelCoder> Walk<'_, C> {
    /// Goes over the offsets a tree is smoothed by, or those that are left of them.
    #[inline(always)]
    pub(super) fn offsets(&mut self, around: Around) {
        let left = self.rules.offsets_left;
        let told = if C::READS {
            self.rules.head.offsets
        } else {
            left
        };
        if told.contains(&true) {
            self.told_offsets(around, told);
        }
    }

    fn told_offsets(&mut self, around: Around, [luma, chroma]: [bool; 2]) {
        for is_there in [around.left, around.above] {
            if is_there && self.offset_flag(IS_TAKEN) == 1 {
                return;
            }
        }
        if luma {
            let kind = self.kind_of_offsets();
            self.offsets_of(kind, true);
        }
        if C::READS {
            self.tree.of_chroma = self.tree.offsets.len();
        } else {
            self.tree.next.offset = self.tree.of_chroma;
        }
        if chroma {
            let kind = self.kind_of_offsets();
            self.offsets_of(kind, true);
            self.offsets_of(kind, false);
        }
    }

    fn kind_of_offsets(&mut self) -> u32 {
        if self.offset_flag(HAS_ANY) == 0 {
            return 0;
        }
        1 + self.offset(|walk, kind| walk.coder.plain(1, kind))
    }

    fn offsets_of(&mut self, kind: u32, tells_edge: bool) {
        if kind == 0 {
            return;
        }
        let most = (1 << (self.rules.film.depth.min(10) - 5)) - 1;
        let sizes = [(); 4].map(|()| self.offset(|walk, size| walk.count(most, size)));
        if kind == BANDS {
            for _ in sizes.into_iter().filter(|size| *size > 0) {
                self.offset(|walk, sign| walk.coder.plain(1, sign));
            }
            self.offset(|walk, band| walk.coder.plain(5, band));
        } else if tells_edge {
            self.offset(|walk, edge| walk.coder.plain(2, edge));
        }
    }

    fn offset_flag(&mut self, at: u8) -> u32 {
        self.offset(|walk, flag| u32::from(walk.coder.flag(at, flag == 1)))
    }

    fn offset(&mut self, step: impl FnOnce(&mut Self, u32) -> u32) -> u32 {
        if C::READS {
            let read = step(self, 0);
            self.tree.offsets.push(read);
            return read;
        }
        let next = self.tree.offsets[self.tree.next.offset];
        self.tree.next.offset += 1;
        step(self, next)
    }
}
