use super::light::contrast;
use super::sheet::{Dot, Sheet};
use super::Ground;

const CLEAR: usize = 0;
const TRACE: f32 = 0.02;
const SOLID: f32 = 0.5;
const GREY: f32 = 0.16;
const SWALLOWED: f32 = 1.7;
const BARE: f32 = 1.2;
const HALF: f32 = 0.5;
const STEPS_ACROSS: usize = 64;
const SHORTEST_STEP: usize = 4;

#[derive(Clone, Copy, Default)]
pub(super) struct Part {
    pub coloured: bool,
    pub ink: f32,
    pub solid: f32,
    pub weak: f32,
    chroma: f32,
    swallowed: f32,
    edge: f32,
    lost_edge: f32,
    open_edge: f32,
}

impl Part {
    fn add(&mut self, dot: &Dot, ground: Ground) {
        self.coloured = is_coloured(dot);
        self.ink += dot.ink;
        self.chroma += dot.ink * dot.chroma;
        if dot.ink > SOLID {
            let tone = ground.tone();
            self.solid += 1.0;
            self.swallowed += swallowed(dot, tone.page);
            self.weak += f32::from(!ground.reaches(tone.weak, dot.luminance));
        }
    }

    fn add_edge(&mut self, dot: &Dot, beside: f32, page: f32) {
        self.edge += 1.0;
        self.lost_edge += swallowed(dot, beside);
        self.open_edge += f32::from(contrast(beside, page) < BARE);
    }

    pub fn has_edge(&self) -> bool {
        self.edge > 0.0
    }

    pub fn is_swallowed(&self, most: f32) -> bool {
        let solid = self.solid > 0.0 && self.swallowed >= most * self.solid;
        solid && self.lost_edge >= most * self.edge
    }

    pub fn is_beside_the_page(&self, least: f32) -> bool {
        self.open_edge >= least * self.edge
    }

    pub fn is_pale(&self) -> bool {
        self.weak > HALF * self.solid
    }

    pub fn has_colour(&self, chroma: f32) -> bool {
        self.chroma > chroma * self.ink
    }
}

fn is_coloured(dot: &Dot) -> bool {
    dot.chroma > GREY
}

fn swallowed(dot: &Dot, beside: f32) -> f32 {
    f32::from(contrast(dot.luminance, beside) < SWALLOWED)
}

pub(super) fn parts(sheet: &Sheet) -> (Vec<usize>, Vec<Part>) {
    let (part_of, count) = parted(sheet, |dot| (dot.ink > TRACE).then(|| is_coloured(dot)));
    let parts = measured(sheet, &part_of, count);
    (part_of, parts)
}

type Kind = fn(&Dot) -> Option<bool>;

pub(super) fn parted(sheet: &Sheet, kind: Kind) -> (Vec<usize>, usize) {
    let mut part_of = vec![CLEAR; sheet.dots.len()];
    let mut count = CLEAR;
    for at in 0..sheet.dots.len() {
        if part_of[at] == CLEAR && kind(&sheet.dots[at]).is_some() {
            count += 1;
            part_of[at] = count;
            fill(sheet, &mut part_of, (at, kind));
        }
    }
    (part_of, count)
}

fn fill(sheet: &Sheet, part_of: &mut [usize], (start, kind): (usize, Kind)) {
    let (part, own) = (part_of[start], kind(&sheet.dots[start]));
    let around = (-1..=1).flat_map(|down| (-1..=1).map(move |across| (across, down)));
    let mut reached = vec![start];
    while let Some(at) = reached.pop() {
        for next in around.clone().filter_map(|step| sheet.beside(at, step)) {
            if part_of[next] == CLEAR && kind(&sheet.dots[next]) == own {
                part_of[next] = part;
                reached.push(next);
            }
        }
    }
}

fn measured(sheet: &Sheet, part_of: &[usize], count: usize) -> Vec<Part> {
    let page = sheet.ground.tone().page;
    let far = (sheet.width / STEPS_ACROSS).max(SHORTEST_STEP) as isize;
    let mut parts = vec![Part::default(); count + 1];
    let drawn = |(at, _): &(usize, &Dot)| part_of[*at] != CLEAR;
    for (at, dot) in sheet.dots.iter().enumerate().filter(drawn) {
        let part = &mut parts[part_of[at]];
        part.add(dot, sheet.ground);
        if dot.ink <= SOLID {
            continue;
        }
        for step in [(far, 0), (-far, 0), (0, far), (0, -far)] {
            let beside = sheet.beside(at, step);
            if beside.is_none_or(|there| part_of[there] != part_of[at]) {
                let beside = beside.map_or(page, |there| sheet.dots[there].on_page);
                part.add_edge(dot, beside, page);
            }
        }
    }
    parts
}
