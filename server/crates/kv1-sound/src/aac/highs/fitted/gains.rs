use std::ops::Range;

use crate::aac::highs::bands::Bands;
use crate::aac::highs::head::Limits;
use crate::aac::highs::slot::{BANDS, PerBand, Slot};
use crate::aac::highs::told::Told;

/// How much stronger each band is made, and how strong the noise and the tone put in it
/// are.
#[derive(Clone)]
pub(in crate::aac::highs) struct Gains {
    pub(super) sound: PerBand,
    pub(super) noise: PerBand,
    pub(super) tone: PerBand,
}

/// What a part is told to be.
pub(super) struct Aim {
    loud: PerBand,
    noise: PerBand,
    /// Whether a tone may be in the band it was told in.
    edges: Vec<usize>,
}

pub(super) struct Part<'a> {
    pub(super) aim: Aim,
    pub(super) tones: [bool; BANDS],
    pub(super) is_sudden: bool,
    pub(super) limits: &'a Limits,
}

/// The energies of some bands together.
#[derive(Default)]
struct Sums {
    aim: f32,
    now: f32,
}

// What keeps a sum of nothing from being divided by.
const NEARLY_NOTHING: f32 = 1e-12;

impl Aim {
    /// That of the part number `nth`.
    pub(super) fn of((told, nth): (&Told, usize), bands: &Bands) -> Self {
        let grid = &told.grid;
        let edges = bands.told(grid.is_fine[nth]);
        let half = grid.edges[nth] >= grid.noise[1];
        Self {
            loud: spread(&told.loud[nth], edges),
            noise: spread(&told.noise[usize::from(half)], &bands.noise),
            edges: edges.to_vec(),
        }
    }
}

// Every band as its level is.
fn spread(levels: &[f32], edges: &[usize]) -> PerBand {
    let mut each = [0.0; BANDS];
    for (level, edges) in levels.iter().zip(edges.windows(2)) {
        each[edges[0]..edges[1]].fill(*level);
    }
    each
}

impl Gains {
    pub(super) const NONE: Self = Self {
        sound: [0.0; BANDS],
        noise: [0.0; BANDS],
        tone: [0.0; BANDS],
    };

    /// Adds as much of the sound and the noise of `more` as its `share`.
    pub(super) fn add(&mut self, share: f32, more: &Self, all: Range<usize>) {
        for band in all {
            self.sound[band] += share * more.sound[band];
            self.noise[band] += share * more.noise[band];
        }
    }

    pub(super) fn strengthen(&self, slot: &mut Slot, all: Range<usize>) {
        for band in all {
            slot.re[band] *= self.sound[band];
            slot.im[band] *= self.sound[band];
        }
    }
}

impl Part<'_> {
    /// What the high notes in `slots` are made to be what is told with.
    pub(super) fn gains(&self, slots: &[Slot], bands: &Bands) -> Gains {
        let now = self.energy(slots, bands.all());
        let mut gains = Gains::NONE;
        for edges in self.aim.edges.windows(2) {
            let has_tone = self.tones[edges[0]..edges[1]].contains(&true);
            for (band, now) in now.iter().enumerate().take(edges[1]).skip(edges[0]) {
                self.choose(band, (*now, has_tone), &mut gains);
            }
        }
        for edges in bands.limits.windows(2) {
            self.limit(edges[0]..edges[1], &now, &mut gains);
        }
        gains
    }

    fn energy(&self, slots: &[Slot], all: Range<usize>) -> PerBand {
        let mut energy = [0.0; BANDS];
        for slot in slots {
            for band in all.clone() {
                energy[band] += slot.re[band] * slot.re[band] + slot.im[band] * slot.im[band];
            }
        }
        let share = 1.0 / slots.len() as f32;
        energy.iter_mut().for_each(|energy| *energy *= share);
        if !self.limits.is_each_apart {
            for edges in self.aim.edges.windows(2) {
                let some = &mut energy[edges[0]..edges[1]];
                let mean = some.iter().sum::<f32>() / some.len() as f32;
                some.fill(mean);
            }
        }
        energy
    }

    // What is told is shared between the sound that is there, noise and a tone.
    fn choose(&self, band: usize, (now, has_tone): (f32, bool), gains: &mut Gains) {
        let (loud, noise) = (self.aim.loud[band], self.aim.noise[band]);
        let each = loud / (1.0 + noise);
        gains.noise[band] = (each * noise).sqrt();
        gains.tone[band] = if self.tones[band] { each.sqrt() } else { 0.0 };
        let sound = match (has_tone, self.is_sudden) {
            (true, _) => each * noise,
            (false, true) => loud,
            (false, false) => each,
        };
        gains.sound[band] = (sound / (1.0 + now)).sqrt();
    }

    // No band is made much stronger than those around it, and together they are as loud
    // as told.
    fn limit(&self, bands: Range<usize>, now: &PerBand, gains: &mut Gains) {
        const MOST: [f32; 4] = [0.707_95, 1.0, 1.412_54, 1e10];
        const STRONGEST: f32 = 1e5;
        const LOUDER: f32 = 1.584_893_2;
        let mut sums = Sums::default();
        for band in bands.clone() {
            sums.aim += self.aim.loud[band];
            sums.now += now[band];
        }
        let strongest = MOST[usize::from(self.limits.most)] * sums.ratio().sqrt();
        let strongest = strongest.min(STRONGEST);
        let mut made = Sums {
            aim: sums.aim,
            now: 0.0,
        };
        for band in bands.clone() {
            let sound = &mut gains.sound[band];
            if *sound > strongest {
                gains.noise[band] *= strongest / *sound;
                *sound = strongest;
            }
            made.now += now[band] * *sound * *sound + self.added(band, gains);
        }
        let louder = made.ratio().sqrt().min(LOUDER);
        for band in bands {
            gains.sound[band] *= louder;
            gains.noise[band] *= louder;
            gains.tone[band] *= louder;
        }
    }

    // The energy of what is put in a band.
    fn added(&self, band: usize, gains: &Gains) -> f32 {
        let (tone, noise) = (gains.tone[band], gains.noise[band]);
        if tone > 0.0 {
            tone * tone
        } else if self.is_sudden {
            0.0
        } else {
            noise * noise
        }
    }
}

impl Sums {
    fn ratio(&self) -> f32 {
        self.aim / self.now.max(NEARLY_NOTHING)
    }
}
