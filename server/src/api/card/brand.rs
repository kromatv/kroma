//! The KROMA brand lockup painted onto a preview card ("KR" + chromatic wheel +
//! "MA"). Mirrors the official lockup export (kroma-lockup-*.svg), but drawn
//! from tiny-skia primitives so a card needs no SVG rasteriser and no system font.

use std::sync::LazyLock;

use fontdue::Font;
use tiny_skia::{Paint, PathBuilder, Pixmap, Stroke, Transform};

use super::{bundled, draw_text, text_width, TextStyle, MARGIN, WHITE};

static WORDMARK_FONT: LazyLock<Font> = LazyLock::new(|| {
    bundled(include_bytes!(
        "../../../../packages/ui/src/assets/fonts/SchibstedGrotesk-ExtraBold.ttf"
    ))
});

// Wheel segment colours, in paint order: clockwise from 12 o'clock.
const WHEEL: [(u8, u8, u8); 6] = [
    (242, 104, 92),
    (244, 182, 66),
    (95, 191, 143),
    (79, 157, 224),
    (99, 102, 241),
    (168, 85, 247),
];

/// Paints the lockup right-aligned to the margin and vertically centred on `cy`.
/// The em ratios come from the official export; `s` scales every metric off the
/// 640×360 layout (2.0 on the 1280×720 Top Shelf card).
pub(super) fn paint(pm: &mut Pixmap, cy: f32, s: f32) {
    let f = &*WORDMARK_FONT;
    let size = 20.0 * s;
    let tracking = size * -0.014;
    let wheel = size * 0.91;
    let (gap_l, gap_r) = (size * 0.055, size * 0.09);

    let w_kr = text_width(f, "KR", size, tracking);
    let w_ma = text_width(f, "MA", size, tracking);
    let total = w_kr + gap_l + wheel + gap_r + w_ma;
    let x0 = pm.width() as f32 - MARGIN * s - total;
    let baseline = cy + size * 0.32;

    let style = TextStyle {
        size,
        color: WHITE,
        tracking,
    };
    draw_text(pm, f, "KR", x0, baseline, &style);
    let wx = x0 + w_kr + gap_l;
    let wy = baseline + size * 0.095 - wheel;
    paint_wheel(pm, wx, wy, wheel);
    draw_text(pm, f, "MA", wx + wheel + gap_r, baseline, &style);
}

// Six arcs of 60 degrees, each one cubic Bezier stroked as wide as the ring: hub and rim are 15 and 44
// parts of the official mark, whose diameter `size` is 88 of them.
fn paint_wheel(pm: &mut Pixmap, x: f32, y: f32, size: f32) {
    // 4/3 tan(15 deg), exact to sub-pixel at card scale.
    const K: f32 = 0.357_264_3;
    let part = size / 88.0;
    let (cx, cy, r) = (x + size / 2.0, y + size / 2.0, 29.5 * part);
    let ring = Stroke {
        width: 29.0 * part,
        ..Default::default()
    };

    for (i, &(red, green, blue)) in WHEEL.iter().enumerate() {
        // 0 at 12 o'clock, clockwise.
        let (sin1, cos1) = (i as f32 * 60.0).to_radians().sin_cos();
        let (sin2, cos2) = (i as f32 * 60.0 + 60.0).to_radians().sin_cos();
        let mut arc = PathBuilder::new();
        arc.move_to(cx + r * sin1, cy - r * cos1);
        arc.cubic_to(
            cx + r * (sin1 + K * cos1),
            cy - r * (cos1 - K * sin1),
            cx + r * (sin2 - K * cos2),
            cy - r * (cos2 + K * sin2),
            cx + r * sin2,
            cy - r * cos2,
        );
        if let Some(arc) = arc.finish() {
            let mut paint = Paint::default();
            paint.set_color_rgba8(red, green, blue, 255);
            pm.stroke_path(&arc, &paint, &ring, Transform::identity(), None);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::api::card::W;

    const H: u32 = W * 9 / 16;

    #[test]
    fn lockup_paints_in_the_top_right_corner() {
        let mut pm = Pixmap::new(W, H).expect("pixmap");
        paint(&mut pm, MARGIN + 21.0, 1.0);
        let lit = |x: u32, y: u32| pm.pixel(x, y).is_some_and(|p| p.alpha() > 0);
        assert!(
            (W / 2..W).any(|x| (0..80).any(|y| lit(x, y))),
            "the lockup drew nothing"
        );
        assert!(
            !(0..H).any(|y| lit(W - 1, y)),
            "the lockup spilled past the margin"
        );
        assert!(
            !(0..W).any(|x| (H / 2..H).any(|y| lit(x, y))),
            "the lockup leaked downward"
        );
    }
}
