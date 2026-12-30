use super::parts::parted;
use super::sheet::{Dot, Sheet};
use super::Ground;

const SOLID: f32 = 0.5;
const WIDEST: usize = 3;
const RIMS_ACROSS: usize = 250;
const SMALLEST_HOLE: usize = 8;
const OF_A_STROKE: f32 = 0.35;
const THINNEST: f32 = 0.6;
const BEFORE: [((isize, isize), f32); 4] = [
    ((-1, 0), 1.0),
    ((-1, -1), 1.4),
    ((0, -1), 1.0),
    ((1, -1), 1.4),
];

pub(super) fn rim(sheet: &Sheet, part_of: &[usize]) -> Vec<f32> {
    if sheet.ground == Ground::Dark {
        return vec![0.0; sheet.dots.len()];
    }
    let down = sheet.dots.len() / sheet.width;
    let widest = (sheet.width.max(down * WIDEST) / RIMS_ACROSS).max(1);
    let depth = depths(sheet, page(sheet, SMALLEST_HOLE * widest * widest));
    let mut deepest = vec![0.0_f32; part_of.iter().max().map_or(0, |last| last + 1)];
    for (part, depth) in part_of.iter().zip(&depth) {
        deepest[*part] = deepest[*part].max(*depth);
    }
    let edge = |((dot, depth), part): ((&Dot, f32), &usize)| {
        let width = (OF_A_STROKE * deepest[*part]).clamp(THINNEST, widest as f32);
        (width + 1.0 - depth).clamp(0.0, width.min(1.0)) * (dot.ink / SOLID).min(1.0)
    };
    sheet
        .dots
        .iter()
        .zip(depth)
        .zip(part_of)
        .map(edge)
        .collect()
}

fn page(sheet: &Sheet, smallest: usize) -> Vec<bool> {
    let (area_of, count) = parted(sheet, |dot| (dot.ink <= SOLID).then_some(true));
    let mut areas = vec![0; count + 1];
    for area in &area_of {
        areas[*area] += 1;
    }
    let is_page = |area: usize| area > 0 && areas[area] >= smallest;
    area_of.into_iter().map(is_page).collect()
}

fn depths(sheet: &Sheet, page: Vec<bool>) -> Vec<f32> {
    let start = |is_page| if is_page { 0.0 } else { f32::INFINITY };
    let mut depth: Vec<f32> = page.into_iter().map(start).collect();
    let nearest = |depth: &[f32], at: usize, way: isize| {
        let from = BEFORE.map(|((across, down), far)| {
            let there = sheet.beside(at, (across * way, down * way));
            there.map_or(0.0, |there| depth[there]) + far
        });
        from.into_iter().fold(depth[at], f32::min)
    };
    for at in 0..depth.len() {
        depth[at] = nearest(&depth, at, 1);
    }
    for at in (0..depth.len()).rev() {
        depth[at] = nearest(&depth, at, -1);
    }
    depth
}
