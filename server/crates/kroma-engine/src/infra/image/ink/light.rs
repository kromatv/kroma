use std::sync::LazyLock;

use tiny_skia::ColorU8;

pub(super) const SOFT: f32 = 0.26;
const VIVID: f32 = 0.45;
const RIM: f32 = 0.06;

pub(super) type Rgb = [f32; 3];

pub(super) fn luminance([red, green, blue]: Rgb) -> f32 {
    0.2126 * red + 0.7152 * green + 0.0722 * blue
}

pub(super) fn chroma(colour: ColorU8) -> f32 {
    let [red, green, blue] = [colour.red(), colour.green(), colour.blue()];
    f32::from(red.max(green).max(blue) - red.min(green).min(blue)) / 255.0
}

pub(super) fn vividness(colour: ColorU8) -> f32 {
    ((chroma(colour) - 0.2) / 0.4).clamp(0.0, 1.0)
}

pub(super) fn contrast(one: f32, other: f32) -> f32 {
    (one.max(other) + 0.05) / (one.min(other) + 0.05)
}

pub(super) fn brightened(light: Rgb, wanted: f32) -> Rgb {
    let most = light.into_iter().fold(0.0, f32::max);
    if most == 0.0 {
        return [wanted; 3];
    }
    let scale = (wanted / luminance(light)).clamp(1.0, 1.0 / most);
    let light = light.map(|c| c * scale);
    let short = (wanted - luminance(light)).max(0.0);
    let white = short / (1.0 - wanted + short);
    light.map(|c| c + (1.0 - c) * white)
}

pub(super) fn dimmed(light: Rgb, vividness: f32, rim: f32) -> Rgb {
    let light = gilded(light, vividness);
    let inside = SOFT + (VIVID - SOFT) * vividness;
    let wanted = inside + (RIM - inside) * rim;
    let scale = (wanted / luminance(light)).min(1.0);
    light.map(|c| c * scale)
}

fn gilded([red, green, blue]: Rgb, vividness: f32) -> Rgb {
    let yellow = ((red - blue) / (green - blue).max(f32::EPSILON) - 0.8).clamp(0.0, 0.2) / 0.2;
    let gold = blue + (0.65 - 0.2 * vividness) * (red - blue);
    let enough = (VIVID - luminance([red, 0.0, blue])) / 0.7152;
    let less = green.min(gold.max(enough));
    [red, green + (less - green) * yellow, blue]
}

static LINEAR: LazyLock<[f32; 256]> = LazyLock::new(|| {
    std::array::from_fn(|c| match c as f32 / 255.0 {
        dark if dark <= 0.04045 => dark / 12.92,
        light => ((light + 0.055) / 1.055).powf(2.4),
    })
});

pub(super) fn linear(colour: ColorU8) -> Rgb {
    [colour.red(), colour.green(), colour.blue()].map(|c| LINEAR[usize::from(c)])
}

pub(super) fn encoded(light: f32) -> f32 {
    if light <= 0.003_130_8 {
        light * 12.92
    } else {
        1.055 * light.powf(1.0 / 2.4) - 0.055
    }
}
