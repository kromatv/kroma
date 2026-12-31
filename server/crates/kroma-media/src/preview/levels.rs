use std::ops::Range;

/// How many samples of sound go with one picture of a window.
pub(super) const SAMPLES_A_SLOT: usize = 640;
const RUMBLE: f32 = 0.95;
const SILENCE: f32 = -60.0;
const MUCH_QUIETER: f32 = 18.0;

/// How loud each moment of a window is where voices are, in decibels.
pub(super) struct Levels {
    each: Vec<f32>,
    usual: f32,
}

impl Levels {
    /// Of `sound`, one channel of 16 bits.
    pub fn of(sound: &[u8]) -> Self {
        let (samples, _) = sound.as_chunks::<2>();
        let samples: Vec<f32> = samples
            .iter()
            .map(|two| f32::from(i16::from_le_bytes(*two)) / 32768.0)
            .collect();
        let each: Vec<f32> = samples.chunks(SAMPLES_A_SLOT).map(level).collect();
        Self {
            usual: usual(&each),
            each,
        }
    }

    /// How much quieter than usual all of `slots` are, from 0 to 1. Nobody speaks
    /// where it is near 1.
    pub fn calm(&self, slots: Range<usize>) -> f32 {
        let heard = self.each.iter().take(slots.end).skip(slots.start);
        let loudest = heard.copied().reduce(f32::max);
        let quieter = loudest.map_or(0.0, |loudest| self.usual - loudest);
        (quieter / MUCH_QUIETER).clamp(0.0, 1.0)
    }
}

fn level(samples: &[f32]) -> f32 {
    let voiced = samples.windows(2).map(|two| two[1] - RUMBLE * two[0]);
    let power: f32 = voiced.map(|sample| sample * sample).sum();
    (10.0 * (power / samples.len() as f32).log10()).max(SILENCE)
}

// As loud as the louder quarter of it begins to be: what is said, where someone speaks.
fn usual(each: &[f32]) -> f32 {
    let mut sorted = each.to_vec();
    sorted.sort_by(f32::total_cmp);
    sorted.get(sorted.len() * 3 / 4).copied().unwrap_or(SILENCE)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn heard(parts: &[(usize, i16)]) -> Levels {
        let samples = parts.iter().flat_map(|(slots, loud)| {
            (0..slots * SAMPLES_A_SLOT).map(move |at| if at % 2 == 0 { *loud } else { -loud })
        });
        Levels::of(&samples.flat_map(i16::to_le_bytes).collect::<Vec<u8>>())
    }

    #[test]
    fn a_pause_between_two_sentences_is_calm_and_a_sentence_is_not() {
        let levels = heard(&[(20, 8000), (6, 40), (20, 8000)]);

        assert_eq!([2..8, 20..26, 40..60].map(|slots| levels.calm(slots)), [0.0, 1.0, 0.0]);
    }

    #[test]
    fn a_pause_someone_speaks_in_for_a_moment_is_not_calm() {
        let levels = heard(&[(20, 8000), (3, 40), (1, 8000), (3, 40), (20, 8000)]);

        assert!(levels.calm(20..27) < 0.01);
    }

    #[test]
    fn music_that_never_stops_is_as_calm_anywhere_and_so_is_no_sound_at_all() {
        let music = heard(&[(100, 8000)]);
        let nothing = [Levels::of(&[]), heard(&[(100, 0)])];

        assert!((0..95).all(|at| music.calm(at..at + 5) < 0.01));
        assert_eq!(nothing.map(|levels| levels.calm(3..9)), [0.0; 2]);
    }

    #[test]
    fn a_rumble_no_voice_makes_hides_no_pause() {
        let rumble = |at: usize| (at as f32 / SAMPLES_A_SLOT as f32 * std::f32::consts::TAU).sin();
        let spoken = |at: usize| if at % 2 == 0 { 0.2 } else { -0.2 };
        let samples = (0..40 * SAMPLES_A_SLOT).map(|at| match at / SAMPLES_A_SLOT {
            15..25 => 0.4 * rumble(at),
            _ => 0.4 * rumble(at) + spoken(at),
        });
        let bytes: Vec<u8> =
            samples.flat_map(|sample| ((sample * 32767.0) as i16).to_le_bytes()).collect();

        let levels = Levels::of(&bytes);

        assert!(levels.calm(16..24) > 0.9);
    }
}
