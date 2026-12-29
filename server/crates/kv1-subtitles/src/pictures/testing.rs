use std::io::Read;

use flate2::read::ZlibDecoder;

use super::Picture;
use super::bitmap::Colour;

/// A PNG file taken apart: its size, how many bits a pixel has, and its pixels.
#[derive(Debug, PartialEq)]
pub(super) struct Shown {
    pub(super) size: (u32, u32),
    pub(super) bits: u8,
    pub(super) pixels: Vec<Colour>,
}

fn chunks(file: &[u8]) -> Vec<(&[u8], &[u8])> {
    let mut left = file.strip_prefix(b"\x89PNG\r\n\x1a\n").expect("a PNG file");
    let mut chunks = Vec::new();
    while let Some((length, after)) = left.split_first_chunk::<4>() {
        let (kind, after) = after.split_at(4);
        let (content, after) = after.split_at(u32::from_be_bytes(*length) as usize);
        chunks.push((kind, content));
        left = &after[4..];
    }
    chunks
}

pub(super) fn shown(file: &[u8]) -> Shown {
    let chunks = chunks(file);
    let of = |name: &[u8]| {
        let chunk = chunks.iter().find(|(kind, _)| *kind == name);
        chunk.expect("a chunk").1
    };
    let head = of(b"IHDR");
    let number = |at: usize| u32::from_be_bytes(*head[at..].first_chunk().expect("a number"));
    let (size, bits) = ((number(0), number(4)), head[8]);
    let mut rows = Vec::new();
    let mut packed = ZlibDecoder::new(of(b"IDAT"));
    packed.read_to_end(&mut rows).expect("rows");
    let colours = colours(of(b"PLTE"), of(b"tRNS"));
    let places = places(&rows, size.0 as usize, bits.into());
    let pixels = places.into_iter().map(|place| colours[place]).collect();
    Shown { size, bits, pixels }
}

fn colours(shades: &[u8], covers: &[u8]) -> Vec<Colour> {
    let covers = covers.iter().copied().chain(std::iter::repeat(u8::MAX));
    let shades = shades.as_chunks::<3>().0.iter();
    let colour = |([red, green, blue], cover): (&[u8; 3], u8)| [*red, *green, *blue, cover];
    shades.zip(covers).map(colour).collect()
}

fn places(rows: &[u8], width: usize, bits: usize) -> Vec<usize> {
    let place = |row: &[u8], x: usize| {
        let byte = usize::from(row[1 + x * bits / 8]);
        byte >> (8 - bits - x * bits % 8) & ((1 << bits) - 1)
    };
    let rows = rows.chunks(1 + (width * bits).div_ceil(8));
    let of_row = |row| (0..width).map(move |x| place(row, x));
    rows.flat_map(of_row).collect()
}

impl Picture {
    pub(super) fn at(&self) -> [u16; 4] {
        [self.x, self.y, self.width, self.height]
    }
}
