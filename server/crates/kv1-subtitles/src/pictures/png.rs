use std::io::Write;

use flate2::write::ZlibEncoder;
use flate2::{Compression, Crc};

use super::bitmap::{Bitmap, Colour};

const BEGINS: &[u8] = b"\x89PNG\r\n\x1a\n";
const BY_PALETTE: u8 = 3;
const PLAIN_ROW: u8 = 0;
const UNSEEN: Colour = [0; 4];

/// The colours of a bitmap that are in it, the ones the film is seen through
/// first, as the file lists how much each covers up to the last that does not
/// cover all.
struct Palette {
    colours: Vec<Colour>,
    of_pixel: [u8; 256],
}

impl Palette {
    fn of(bitmap: &Bitmap) -> Self {
        let mut is_used = [false; 256];
        bitmap
            .pixels
            .iter()
            .for_each(|pixel| is_used[usize::from(*pixel)] = true);
        let colour = |pixel: usize| match bitmap.colours.get(pixel) {
            Some(colour) if colour[3] > 0 => *colour,
            _ => UNSEEN,
        };
        let used = (0..256).filter(|pixel| is_used[*pixel]);
        let mut colours: Vec<Colour> = used.map(colour).collect();
        colours.sort_unstable_by_key(|colour| (colour[3], *colour));
        colours.dedup();
        let place = |pixel| {
            colours
                .iter()
                .position(|one| *one == colour(pixel))
                .unwrap_or(0) as u8
        };
        Self {
            of_pixel: std::array::from_fn(place),
            colours,
        }
    }

    fn shades(&self) -> Vec<u8> {
        let shades = self.colours.iter().flat_map(|colour| &colour[..3]);
        shades.copied().collect()
    }

    fn covers(&self) -> Vec<u8> {
        let covers = self.colours.iter().map(|colour| colour[3]);
        covers.take_while(|cover| *cover < u8::MAX).collect()
    }

    fn bits(&self) -> usize {
        match self.colours.len() {
            0..=2 => 1,
            3..=4 => 2,
            5..=16 => 4,
            _ => 8,
        }
    }
}

/// `bitmap` as a PNG file.
pub(super) fn written(bitmap: &Bitmap) -> Vec<u8> {
    let palette = Palette::of(bitmap);
    let bits = palette.bits();
    let (width, height) = bitmap.size();
    let sizes = [
        u32::from(width).to_be_bytes(),
        u32::from(height).to_be_bytes(),
    ]
    .concat();
    let how = [bits as u8, BY_PALETTE, 0, 0, 0];
    let mut file = BEGINS.to_vec();
    chunk(&mut file, b"IHDR", &[&sizes[..], &how].concat());
    chunk(&mut file, b"PLTE", &palette.shades());
    chunk(&mut file, b"tRNS", &palette.covers());
    chunk(&mut file, b"IDAT", &packed(bitmap, &palette, bits));
    chunk(&mut file, b"IEND", &[]);
    file
}

fn packed(bitmap: &Bitmap, palette: &Palette, bits: usize) -> Vec<u8> {
    let mut rows = Vec::with_capacity(bitmap.pixels.len() * bits / 8 + bitmap.pixels.len() / 8);
    for row in bitmap.rows() {
        rows.push(PLAIN_ROW);
        rows.extend(row.chunks(8 / bits).map(|together| {
            let places = together
                .iter()
                .map(|pixel| palette.of_pixel[usize::from(*pixel)]);
            let shifts = (0..8 / bits).rev().map(|place| place * bits);
            places
                .zip(shifts)
                .fold(0, |byte, (place, shift)| byte | place << shift)
        }));
    }
    let mut packing = ZlibEncoder::new(Vec::new(), Compression::new(8));
    // Writing to memory does not fail.
    let _ = packing.write_all(&rows);
    packing.finish().unwrap_or_default()
}

fn chunk(file: &mut Vec<u8>, kind: &[u8; 4], content: &[u8]) {
    let mut check = Crc::new();
    check.update(kind);
    check.update(content);
    file.extend_from_slice(&(content.len() as u32).to_be_bytes());
    file.extend_from_slice(kind);
    file.extend_from_slice(content);
    file.extend_from_slice(&check.sum().to_be_bytes());
}

#[cfg(test)]
mod tests;
