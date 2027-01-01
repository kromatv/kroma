// True 16:9, both dimensions even so 4:2:0 chroma never coerces the crop to an
// odd size, which would drift a client's `background-position`.
pub const TILE_W: u32 = 160;
pub const TILE_H: u32 = 90;

const MAX_TILES: u32 = 240;
const MIN_INTERVAL: u32 = 2;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Plan {
    pub interval: u32,
    pub cols: u32,
    pub rows: u32,
    pub count: u32,
}

impl Plan {
    pub fn for_duration(dur_s: f64) -> Self {
        let interval = ((dur_s / f64::from(MAX_TILES)).ceil() as u32).max(MIN_INTERVAL);
        let count = (dur_s as u32 / interval + 1).min(MAX_TILES);
        let cols = f64::from(count).sqrt().ceil() as u32;
        let rows = count.div_ceil(cols);
        Self {
            interval,
            cols,
            rows,
            count,
        }
    }

    /// The second tile `index` is sampled at.
    pub fn at(&self, index: u32) -> u32 {
        index * self.interval
    }

    /// The second each tile is sampled at, in their order.
    pub fn seconds(&self) -> Vec<u32> {
        (0..self.count).map(|index| self.at(index)).collect()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sheet(seconds: f64) -> [u32; 4] {
        let plan = Plan::for_duration(seconds);
        [plan.interval, plan.count, plan.cols, plan.rows]
    }

    #[test]
    fn a_long_film_still_fits_one_sheet() {
        assert_eq!(sheet(7200.0), [30, 240, 16, 15]);
    }

    #[test]
    fn a_short_clip_is_sampled_no_finer_than_the_floor() {
        assert_eq!(sheet(60.0), [2, 31, 6, 6]);
        assert_eq!(sheet(0.0), [2, 1, 1, 1]);
    }

    #[test]
    fn the_last_tile_of_a_plan_lands_inside_the_runtime() {
        let plan = Plan::for_duration(658.0);

        assert_eq!([plan.at(0), plan.at(1), plan.at(5)], [0, 3, 15]);
        assert!(plan.at(plan.count - 1) <= 658);
        assert_eq!(plan.seconds()[..3], [0, 3, 6]);
        assert_eq!(plan.seconds().len(), 220);
    }
}
