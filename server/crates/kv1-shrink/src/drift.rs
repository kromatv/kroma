//! How far the smaller picture is from the one of the film, followed from picture to
//! picture at half the size, eight times as large.

mod angles;
mod border;
mod drawn;
mod moved;
mod plane;
mod turned;

pub(crate) use angles::{angle, line};
pub(crate) use border::{BORDER, CORNER, Near, border, near};
pub(crate) use drawn::draw;
pub(crate) use moved::{From, Rect};
pub(crate) use plane::{Pair, Plane};
pub(crate) use turned::{Coefficients, back, there};

#[cfg(test)]
mod tests;
