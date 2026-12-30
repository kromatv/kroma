use super::light::contrast;
use super::sheet::{Dot, Sheet};
use super::{Ground, Tone};

const CLEAR: usize = 0;
const TRACE: f32 = 0.02;
const SOLID: f32 = 0.5;
const GREY: f32 = 0.16;
const PLAIN: f32 = 0.06;
const PALE: f32 = 0.3;
const SWALLOWED: f32 = 1.7;
const BARE: f32 = 1.2;
const HALF: f32 = 0.5;
const STEPS_ACROSS: usize = 64;
const SHORTEST_STEP: usize = 4;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(super) enum Mend {
    None,
    Turn,
    Tint,
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum Stand {
    Lost,
    Open,
    Held,
}

struct Whole {
    faint: bool,
    dull: bool,
    silver: bool,
}

#[derive(Clone, Copy, Default)]
struct Part {
    coloured: bool,
    ink: f32,
    chroma: f32,
    solid: f32,
    swallowed: f32,
    weak: f32,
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
            self.weak += f32::from(!ground.reaches(tone.tint, dot.luminance));
        }
    }

    fn add_edge(&mut self, dot: &Dot, beside: f32, page: f32) {
        self.edge += 1.0;
        self.lost_edge += swallowed(dot, beside);
        self.open_edge += f32::from(contrast(beside, page) < BARE);
    }

    fn stand(&self, most: f32) -> Stand {
        let lost = self.lost_edge >= most * self.edge && self.swallowed >= most * self.solid;
        match self.edge > 0.0 {
            true if lost => Stand::Lost,
            true if self.open_edge >= HALF * self.edge => Stand::Open,
            _ => Stand::Held,
        }
    }

    fn is_plain(&self) -> bool {
        self.chroma <= PLAIN * self.ink
    }

    fn plain_ink(&self) -> f32 {
        if self.is_plain() {
            self.ink
        } else {
            0.0
        }
    }

    fn mend(&self, stand: Stand, whole: &Whole) -> Mend {
        match stand {
            Stand::Lost if self.is_plain() && !whole.silver => Mend::Turn,
            Stand::Lost if self.chroma <= PALE * self.ink => Mend::Tint,
            Stand::Lost | Stand::Open if whole.dull => Mend::Tint,
            _ if whole.faint && self.coloured => Mend::Tint,
            _ => Mend::None,
        }
    }
}

impl Whole {
    fn of(stood: &[(Part, Stand)], tone: &Tone, faint: bool) -> Self {
        let sum = |of: fn(&Part) -> f32, stands: &[Stand]| -> f32 {
            let there = stood.iter().filter(|(_, stand)| stands.contains(stand));
            there.map(|(part, _)| of(part)).sum()
        };
        let bare = [Stand::Lost, Stand::Open];
        let (weak, solid) = (sum(|part| part.weak, &bare), sum(|part| part.solid, &bare));
        let dull = tone.dull.is_some_and(|share| weak >= share * solid);
        let silver = sum(Part::plain_ink, &[Stand::Open]) > sum(Part::plain_ink, &[Stand::Lost]);
        Self {
            faint,
            dull,
            silver: dull && silver,
        }
    }
}

fn is_coloured(dot: &Dot) -> bool {
    dot.chroma > GREY
}

fn swallowed(dot: &Dot, beside: f32) -> f32 {
    f32::from(contrast(dot.luminance, beside) < SWALLOWED)
}

pub(super) fn mends(sheet: &Sheet) -> (Vec<usize>, Vec<Mend>) {
    let (part_of, count) = parted(sheet);
    let (tone, faint) = (sheet.ground.tone(), sheet.is_faint());
    let most = if faint { HALF } else { tone.most };
    let stood: Vec<_> = measured(sheet, &part_of, count)
        .into_iter()
        .map(|part| (part, part.stand(most)))
        .collect();
    let whole = Whole::of(&stood, tone, faint);
    let needs = stood
        .iter()
        .map(|(part, stand)| part.mend(*stand, &whole))
        .collect();
    (part_of, needs)
}

fn parted(sheet: &Sheet) -> (Vec<usize>, usize) {
    let mut part_of = vec![CLEAR; sheet.dots.len()];
    let mut count = CLEAR;
    for at in 0..sheet.dots.len() {
        if part_of[at] == CLEAR && sheet.dots[at].ink > TRACE {
            count += 1;
            fill(sheet, &mut part_of, (at, count));
        }
    }
    (part_of, count)
}

fn fill(sheet: &Sheet, part_of: &mut [usize], (start, part): (usize, usize)) {
    let coloured = is_coloured(&sheet.dots[start]);
    let around = (-1..=1).flat_map(|down| (-1..=1).map(move |across| (across, down)));
    let mut reached = vec![start];
    part_of[start] = part;
    while let Some(at) = reached.pop() {
        for next in around.clone().filter_map(|step| sheet.beside(at, step)) {
            let dot = &sheet.dots[next];
            if part_of[next] == CLEAR && dot.ink > TRACE && is_coloured(dot) == coloured {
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
