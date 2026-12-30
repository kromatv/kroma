//! What is written of one tree of blocks, read into memory or written from there.

mod beside;
mod block;
mod cut;
mod node;
mod offsets;
mod part;
mod record;
mod walk;

pub(crate) use beside::Beside;
pub(crate) use cut::Cut;
pub(crate) use record::{Block, Node, Part, Square, Tree};
pub(crate) use walk::{Rules, Walk};

/// Which of the trees round one belong to its slice.
#[derive(Clone, Copy, Debug, Default)]
pub(crate) struct Around {
    pub(crate) left: bool,
    pub(crate) above: bool,
    pub(crate) above_right: bool,
    pub(crate) above_left: bool,
}

#[cfg(test)]
mod tests;
