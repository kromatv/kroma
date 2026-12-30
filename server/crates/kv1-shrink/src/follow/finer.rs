use super::Follow;
use crate::levels::Levels;
use crate::tree::{Block, Node, Square};

/// Whether a tree is followed at full size where it is drawn from its own picture: that
/// is most of it, as after a change of scene, which a picture may not say of itself.
pub(super) fn is_worth(blocks: &[Block]) -> bool {
    let area = |block: &Block| 1u32 << (2 * block.square.size);
    let all: u32 = blocks.iter().map(area).sum();
    let alone = blocks.iter().filter(|block| block.is_alone);
    4 * alone.map(area).sum::<u32>() > 3 * all
}

impl Follow<'_> {
    /// Follows a node of a block drawn from its own picture at full size. Its levels are
    /// chosen at half of it as any others.
    pub(super) fn finer(&mut self, block: &Block, node: &mut Node, levels: &mut Levels) {
        for plane in 0..3 {
            let of = (block, &*node, plane);
            let Some(piece) = self.exact.lean(&self.ways, of, self.kept) else {
                continue;
            };
            if node.has[plane] {
                let was = node.levels[plane];
                self.levels(block, (node, plane, piece.size), levels);
                let both = (&*levels, [was, node.levels[plane]]);
                self.exact.turn((&self.ways, &piece), both, self.kept);
            }
        }
    }

    pub(super) fn whole_tree(&self) -> Square {
        let size = self.means.film.blocks[1];
        Square {
            at: self.vectors.tree.map(|at| (at << size) as i16),
            size: size as u8,
            depth: 0,
        }
    }

    /// Lets blocks that are followed at full size be drawn from one that was not.
    pub(super) fn lend(&mut self, square: Square) {
        self.exact.borrow(square, self.kept);
    }
}
