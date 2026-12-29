use kv1_sound::STEP;

use super::Whole;
use super::end::longest;
use crate::fragment::head_len;
use crate::track::Weight;
use crate::wanted::Sound;

// What a program counted a sample or two short of, and room for the filler.
const TO_SPARE: u64 = 64 << 10;
const BYTES_OF_AAC: u64 = 192_000 / 8;
const AT_MOST: (u64, u64) = (105, 100);

impl Whole {
    /// How long the file is by what the film says of its tracks. What it turns out
    /// to be short of that is filled up at its end.
    pub(super) fn expected(&self) -> Option<u64> {
        let pictures = self.film.weight(self.film.picture());
        let sounds = self.film.sounds().iter().map(|sound| self.heard(sound));
        let weights: Option<Vec<Weight>> = std::iter::once(pictures).chain(sounds).collect();
        let weights = weights?;
        let (pictures, sounds) = weights.split_first()?;
        let heads = self.spans.len() * self.head_len()
            + 16 * pictures.samples as usize
            + 4 * sounds
                .iter()
                .map(|sound| sound.samples as usize)
                .sum::<usize>();
        let texts: usize = self
            .texts
            .iter()
            .map(|text| text.longest(self.spans.len()))
            .sum();
        let index = longest(1 + sounds.len() + self.texts.len(), self.spans.len());
        let data = pictures.bytes + sounds.iter().map(|sound| sound.bytes).sum::<u64>();
        Some(data + (self.init.len() + heads + texts + index) as u64 + TO_SPARE)
    }

    // What comes before the data of a part that has every track in it, but for
    // what it says of each sample.
    fn head_len(&self) -> usize {
        let (sounds, texts) = (self.film.sounds().len(), self.texts.len());
        head_len(0, &vec![1; sounds], &vec![1; texts]) - 4 * sounds - 8 * texts
    }

    fn heard(&self, sound: &Sound) -> Option<Weight> {
        if !sound.is_made() {
            return self.film.weight(sound.track());
        }
        const LAST_ONES: u64 = 4;
        let rate = u64::from(sound.track().rate);
        let lasting = self.film.end() as u64 * rate / u64::from(self.film.picture().scale);
        let samples = lasting / u64::from(STEP) + LAST_ONES;
        let bytes = samples * u64::from(STEP) * BYTES_OF_AAC / rate;
        Some(Weight {
            samples,
            bytes: bytes * AT_MOST.0 / AT_MOST.1,
        })
    }
}
