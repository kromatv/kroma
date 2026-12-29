use super::frame::{Echo, Telling};
use super::tables::{BENDS_LONG, BENDS_LONG_HIGH, BENDS_SHORT, BENDS_SHORT_HIGH, ECHOES};

impl Echo {
    /// How much of each of five samples a period before is heard again, by part.
    pub(super) fn shares(&self) -> [[i32; 5]; 4] {
        let all = ECHOES[self.table];
        self.echoes
            .map(|at| all[at].map(|part| i32::from(part) << 7))
    }

    /// How many samples a period lasts, by part.
    pub(super) fn periods(&self, telling: &Telling) -> [usize; 4] {
        let rate = telling.rate as i32;
        let bend: &[i8] = match (telling.rate, telling.parts) {
            (8, 2) => &BENDS_SHORT[self.bend],
            (8, _) => &BENDS_LONG[self.bend],
            (_, 2) => &BENDS_SHORT_HIGH[self.bend],
            _ => &BENDS_LONG_HIGH[self.bend],
        };
        std::array::from_fn(|part| {
            let more = bend.get(part).copied().unwrap_or(0);
            let period = 2 * rate + self.period + i32::from(more);
            period.clamp(2 * rate, 18 * rate) as usize
        })
    }
}
