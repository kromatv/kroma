//! A title's logo redrawn when the page it stands on would swallow it: a black
//! logo on a dark page comes out white, a coloured one brighter in its own hue.

use std::path::Path;

use serde::Deserialize;
use tiny_skia::{ColorU8, Pixmap, PremultipliedColorU8};

use self::kept::{Kept, AS_IT_IS};
use self::light::{brightened, dimmed, encoded, linear, luminance, vividness, Rgb, SOFT};
use self::mend::{mends, Mend};
use self::parts::parts;
use self::rim::rim;
use self::sheet::Sheet;
use super::images_dir;
use super::pack::read_picture;
use super::rendition::card_logo_png;
use super::webp_header::is_see_through;

mod kept;
mod light;
mod mend;
mod parts;
mod rim;
mod sheet;

const LEAST_REDRAWN: f32 = 0.02;
const LARGEST_COPY: u32 = 2;

/// The tone of what a logo is drawn on.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Ground {
    Dark,
    Light,
}

struct Tone {
    page: f32,
    shown: f32,
    tint: f32,
    weak: f32,
    most: f32,
    beside: f32,
    dull: Option<f32>,
}

const DARK: Tone = Tone {
    page: 0.003,
    shown: 0.13,
    tint: 0.2,
    weak: 0.2,
    most: 0.75,
    beside: 0.0,
    dull: None,
};
const LIGHT: Tone = Tone {
    page: 0.957,
    shown: 0.42,
    tint: SOFT,
    weak: 0.28,
    most: 0.5,
    beside: 0.15,
    dull: Some(0.6),
};

impl Ground {
    fn tone(self) -> &'static Tone {
        match self {
            Self::Dark => &DARK,
            Self::Light => &LIGHT,
        }
    }

    fn reaches(self, wanted: f32, luminance: f32) -> bool {
        match self {
            Self::Dark => luminance >= wanted,
            Self::Light => luminance <= wanted,
        }
    }

    fn tinted(self, colour: ColorU8, rim: f32) -> Rgb {
        match self {
            Self::Dark => brightened(linear(colour), DARK.tint),
            Self::Light => dimmed(linear(colour), vividness(colour), rim),
        }
    }
}

/// The logo cached as `name` redrawn as a PNG that shows on `ground`, or None
/// when it already does, or is not on disk. What it comes to is kept beside the
/// logo, so each is worked out once. Blocking.
pub fn logo_on(data_dir: &Path, name: &str, ground: Ground) -> Option<Vec<u8>> {
    let kept = Kept::of(data_dir, name, ground);
    let known = kept.read().or_else(|| {
        let logo = cached_logo(data_dir, name)?;
        let drawn = redrawn(&logo, ground).unwrap_or_else(|| AS_IT_IS.to_vec());
        kept.write(&drawn);
        Some(drawn)
    })?;
    (known != AS_IT_IS).then_some(known)
}

fn cached_logo(data_dir: &Path, name: &str) -> Option<Vec<u8>> {
    let master = images_dir(data_dir).join(name);
    let path = match name.ends_with(".png") {
        true => master,
        false if is_see_through(&master) => card_logo_png(data_dir, name, LARGEST_COPY)?,
        false => return None,
    };
    read_picture(data_dir, &path).ok()
}

/// `png` redrawn to show on `ground`, or None when it already does.
pub fn redrawn(png: &[u8], ground: Ground) -> Option<Vec<u8>> {
    let mut logo = Pixmap::decode_png(png).ok()?;
    let sheet = Sheet::of(&logo, ground);
    let (part_of, parts) = parts(&sheet);
    let needs = mends(parts, ground.tone(), sheet.is_faint());
    let (mut all, mut changed) = (0.0, 0.0);
    let rim = rim(&sheet, &part_of);
    for (at, pixel) in logo.pixels_mut().iter_mut().enumerate() {
        let dot = &sheet.dots[at];
        let need = Need {
            mend: needs[part_of[at]],
            rim: rim[at],
        };
        let fresh = mended(*pixel, need, ground);
        all += dot.ink;
        if fresh != *pixel {
            changed += dot.ink;
            *pixel = fresh;
        }
    }
    if changed <= LEAST_REDRAWN * all {
        return None;
    }
    logo.encode_png().ok()
}

struct Need {
    mend: Mend,
    rim: f32,
}

fn mended(pixel: PremultipliedColorU8, need: Need, ground: Ground) -> PremultipliedColorU8 {
    let was = pixel.demultiply();
    let light = luminance(linear(was));
    match need.mend {
        Mend::None => pixel,
        Mend::Turn => painted([turned(was); 3], was.alpha()),
        Mend::Tint if need.rim <= 0.0 && ground.reaches(ground.tone().tint, light) => pixel,
        Mend::Tint => {
            let shown = ground.tinted(was, need.rim).map(encoded);
            painted(shown.map(|c| (c * 255.0).round() as u8), was.alpha())
        }
    }
}

fn turned(colour: ColorU8) -> u8 {
    let [red, green, blue] = [colour.red(), colour.green(), colour.blue()];
    255 - red.max(green).max(blue).midpoint(red.min(green).min(blue))
}

fn painted([red, green, blue]: [u8; 3], alpha: u8) -> PremultipliedColorU8 {
    ColorU8::from_rgba(red, green, blue, alpha).premultiply()
}

#[cfg(test)]
mod tests;
