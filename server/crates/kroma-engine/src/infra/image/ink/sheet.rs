use tiny_skia::{Pixmap, PremultipliedColorU8};

use super::light::{linear, luminance};
use super::Ground;

const CELLS_ACROSS: usize = 24;
const SMALLEST_CELL: usize = 4;
const INKED: f32 = 0.08;
const READ_IN_A_CELL: f32 = 0.2;
const READ_IN_ALL: f32 = 0.35;

#[derive(Clone, Copy)]
pub(super) struct Dot {
    pub ink: f32,
    pub chroma: f32,
    pub luminance: f32,
    pub on_page: f32,
}

impl Dot {
    fn of(pixel: PremultipliedColorU8, page: f32) -> Self {
        let colour = pixel.demultiply();
        let [red, green, blue] = [colour.red(), colour.green(), colour.blue()];
        let spread = red.max(green).max(blue) - red.min(green).min(blue);
        let (ink, luminance) = (f32::from(pixel.alpha()) / 255.0, luminance(linear(colour)));
        Self {
            ink,
            chroma: f32::from(spread) / 255.0,
            luminance,
            on_page: luminance * ink + page * (1.0 - ink),
        }
    }
}

pub(super) struct Sheet {
    pub width: usize,
    pub ground: Ground,
    pub dots: Vec<Dot>,
}

impl Sheet {
    pub fn of(logo: &Pixmap, ground: Ground) -> Self {
        let dots = logo
            .pixels()
            .iter()
            .map(|pixel| Dot::of(*pixel, ground.tone().page))
            .collect();
        Self {
            width: logo.width() as usize,
            ground,
            dots,
        }
    }

    pub fn beside(&self, at: usize, (across, down): (isize, isize)) -> Option<usize> {
        let column = (at % self.width).checked_add_signed(across)?;
        let row = (at / self.width).checked_add_signed(down)?;
        let inside = column < self.width && row < self.dots.len() / self.width;
        inside.then_some(row * self.width + column)
    }

    pub fn is_faint(&self) -> bool {
        let side = (self.width / CELLS_ACROSS).max(SMALLEST_CELL);
        let inked = |cell: &&Cell| cell.ink >= INKED * (side * side) as f32;
        let cells = self.cells(side);
        let (shown, all) = cells
            .iter()
            .filter(inked)
            .fold((0.0, 0.0), |(shown, all), cell| {
                let reads = cell.shown >= READ_IN_A_CELL * cell.ink;
                (if reads { shown + 1.0 } else { shown }, all + 1.0)
            });
        shown < READ_IN_ALL * all
    }

    fn cells(&self, side: usize) -> Vec<Cell> {
        let across = self.width.div_ceil(side);
        let down = (self.dots.len() / self.width).div_ceil(side);
        let mut cells = vec![Cell::default(); across * down];
        for (at, dot) in self.dots.iter().enumerate() {
            let cell = &mut cells[at / self.width / side * across + at % self.width / side];
            cell.ink += dot.ink;
            if self.ground.reaches(self.ground.tone().shown, dot.luminance) {
                cell.shown += dot.ink;
            }
        }
        cells
    }
}

#[derive(Clone, Copy, Default)]
struct Cell {
    ink: f32,
    shown: f32,
}
