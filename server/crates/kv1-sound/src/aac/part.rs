use super::LINES;
use super::bands::{Bands, Layout, MOST, PerBand};
use super::channel::Channel;
use super::hearing::{Heard, energies};
use super::layout::{Element, LOW, PAIR};
use super::spectrum::Spectrum;
use super::window::{Chooser, NEXT_SHORT, Window};
use crate::writer::Writer;

/// The bands of the blocks of a part, by how long those are.
pub(super) struct Ruler {
    long: Bands,
    short: Bands,
}

impl Ruler {
    fn new(kind: u32, rate: f32) -> Self {
        let long = if kind == LOW {
            Bands::bass
        } else {
            Bands::long
        };
        Self {
            long: long(rate),
            short: Bands::short(rate),
        }
    }

    fn of(&self, window: Window) -> &Bands {
        match window {
            Window::Short => &self.short,
            _ => &self.long,
        }
    }
}

/// The one or two channels that are coded together in a frame.
pub(super) struct Part {
    kind: u32,
    nth: u32,
    ruler: Ruler,
    chooser: Chooser,
    /// Where each channel is among the samples of a moment.
    speakers: Vec<usize>,
    /// The block before, the one that is coded and the one that comes, of each.
    sound: Vec<Vec<f32>>,
    pub(super) lines: Vec<Vec<f32>>,
    channels: Vec<Channel>,
    window: Window,
    groups: Vec<usize>,
    energies: [PerBand; 4],
}

impl Part {
    /// For the channels of `element`, which are those `speakers` play.
    pub(super) fn new(element: &Element, speakers: &[usize], rate: f32) -> Self {
        let each = |lasting: usize| speakers.iter().map(|_| vec![0.0; lasting]).collect();
        Self {
            kind: element.kind,
            nth: element.nth,
            ruler: Ruler::new(element.kind, rate),
            chooser: Chooser::default(),
            speakers: speakers.to_vec(),
            sound: each(3 * LINES),
            lines: each(LINES),
            channels: speakers.iter().map(|_| Channel::default()).collect(),
            window: Window::Long,
            groups: vec![1],
            energies: [[0.0; MOST]; 4],
        }
    }

    /// Takes in the next 1024 samples of each of `all` the speakers.
    pub(super) fn hear(&mut self, samples: &[f32], all: usize, spectrum: &mut Spectrum) {
        for (sound, speaker) in self.sound.iter_mut().zip(&self.speakers) {
            sound.copy_within(LINES.., 0);
            let samples = samples.iter().skip(*speaker).step_by(all);
            sound[2 * LINES..]
                .iter_mut()
                .zip(samples)
                .for_each(|(kept, sample)| *kept = *sample);
        }
        if self.kind != LOW {
            let next = self.sound.iter();
            let next = next.map(|sound| &sound[NEXT_SHORT - 1..][..=LINES]);
            (self.window, self.groups) = self.chooser.choose(next);
        }
        for (sound, lines) in self.sound.iter().zip(&mut self.lines) {
            spectrum.of(self.window, &sound[..2 * LINES], lines);
        }
        self.energies = energies(both(&self.lines), &self.layout());
    }

    /// Writes it with so much `ease`, and tells how many bits a channel of it took.
    pub(super) fn write(&mut self, out: &mut Writer, ease: f32) -> usize {
        let before = out.bits();
        let layout = Layout {
            bands: self.ruler.of(self.window),
            groups: &self.groups,
        };
        let heard = Heard::of(&self.energies, &layout, (ease, self.kind == PAIR));
        out.put(self.kind, 3);
        out.put(self.nth, 4);
        if self.kind == PAIR {
            out.flag(true);
            write_shape(out, self.window, &layout);
            write_middle(out, &heard.is_middle[..layout.count()]);
        }
        let own = (self.kind != PAIR).then_some(self.window);
        for (at, channel) in self.channels.iter_mut().enumerate() {
            channel.quantize(at, both(&self.lines), (&heard, &layout));
            channel.write(out, &layout, own);
        }
        (out.bits() - before).div_ceil(self.channels.len())
    }

    fn layout(&self) -> Layout<'_> {
        Layout {
            bands: self.ruler.of(self.window),
            groups: &self.groups,
        }
    }
}

// A channel alone is its own other side.
fn both(lines: &[Vec<f32>]) -> [&[f32]; 2] {
    std::array::from_fn(|side| &*lines[side.min(lines.len() - 1)])
}

fn write_middle(out: &mut Writer, is_middle: &[bool]) {
    let any = is_middle.contains(&true);
    out.put(u32::from(any), 2);
    if any {
        is_middle.iter().for_each(|is_middle| out.flag(*is_middle));
    }
}

/// Tells how the lines of a channel, or of a pair, are shared out.
pub(super) fn write_shape(out: &mut Writer, window: Window, layout: &Layout<'_>) {
    let bands = layout.bands.spans.len() as u32;
    out.flag(false);
    out.put(window as u32, 2);
    out.flag(false);
    if window != Window::Short {
        out.put(bands, 6);
        return out.flag(false);
    }
    out.put(bands, 4);
    let goes_on = layout
        .groups
        .iter()
        .flat_map(|blocks| (0..*blocks).map(|block| block > 0));
    goes_on.skip(1).for_each(|goes_on| out.flag(goes_on));
}

#[cfg(test)]
mod tests;
