use anyhow::Result;

use crate::db::{fold_metric_samples, MetricSample, Pool};

use super::mean::Mean;
use super::snapshot::Means;
use super::{DAY, HOUR};

pub(super) const STEP: i64 = 60;

const LADDER: &[(i64, i64)] = &[
    (DAY, 5 * 60),
    (7 * DAY, 30 * 60),
    (30 * DAY, 6 * HOUR),
    (365 * DAY, DAY),
];

const FOLD_EVERY: i64 = HOUR;

#[derive(Default)]
pub(super) struct Rollup {
    opened_at: i64,
    mean: Mean,
}

impl Rollup {
    pub(super) fn add(&mut self, at: i64, point: Means) -> Option<MetricSample> {
        let opened_at = at.div_euclid(STEP) * STEP;
        let closed = if opened_at == self.opened_at {
            None
        } else {
            std::mem::take(self).close()
        };
        self.opened_at = opened_at;
        self.mean.add(point, 1.0);
        closed
    }

    fn close(self) -> Option<MetricSample> {
        self.mean
            .get()
            .map(|mean| mean.stored(self.opened_at, STEP))
    }
}

pub(super) fn fold_due(opened_at: i64) -> bool {
    opened_at.rem_euclid(FOLD_EVERY) == 0
}

pub(super) fn fold(pool: &Pool, now: i64) -> Result<()> {
    for (age, step) in LADDER {
        fold_metric_samples(pool, now - age, *step)?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::metric_samples;

    fn store(pool: &Pool, at: i64, step_secs: i64, level: f64) {
        crate::db::record_metric_sample(pool, &Means::level(level).stored(at, step_secs)).unwrap();
    }

    #[test]
    fn a_window_closes_only_when_the_next_one_opens() {
        let mut rollup = Rollup::default();

        assert!(rollup.add(0, Means::level(10.0)).is_none());
        assert!(rollup.add(30, Means::level(20.0)).is_none());
        let closed = rollup.add(60, Means::level(99.0)).unwrap();

        assert_eq!(closed.at, 0);
        assert_eq!(closed.step_secs, STEP);
        assert_eq!(Means::read(&closed).values(), Means::level(15.0).values());
    }

    #[test]
    fn the_window_after_a_close_averages_only_its_own_samples() {
        let mut rollup = Rollup::default();
        rollup.add(0, Means::level(10.0));
        rollup.add(60, Means::level(40.0));

        let closed = rollup.add(120, Means::level(0.0)).unwrap();

        assert_eq!(closed.at, 60);
        assert_eq!(closed.cpu_kroma, 40.0);
    }

    #[test]
    fn a_fold_is_due_once_an_hour() {
        assert!(fold_due(0));
        assert!(fold_due(7 * HOUR));
        assert!(!fold_due(HOUR - STEP));
        assert!(!fold_due(HOUR + STEP));
    }

    #[test]
    fn the_ladder_folds_each_row_to_the_width_its_age_earns() {
        let pool = kroma_db::testing::temp_pool("metrics-ladder");
        let now = 400 * DAY;
        for (age, level) in [
            (HOUR, 1.0),
            (2 * DAY, 2.0),
            (10 * DAY, 3.0),
            (60 * DAY, 4.0),
        ] {
            store(&pool, now - age, STEP, level);
        }
        store(&pool, now - 380 * DAY, 6 * HOUR, 5.0);

        fold(&pool, now).unwrap();

        let widths: Vec<i64> = metric_samples(&pool, 0, now + 1)
            .unwrap()
            .iter()
            .map(|s| s.step_secs)
            .collect();
        assert_eq!(widths, vec![DAY, 6 * HOUR, 30 * 60, 5 * 60, STEP]);
    }

    #[test]
    fn a_row_young_enough_for_every_tier_keeps_its_own_width() {
        let pool = kroma_db::testing::temp_pool("metrics-ladder-young");
        let now = 400 * DAY;
        store(&pool, now - 60, STEP, 7.0);

        fold(&pool, now).unwrap();

        let rows = metric_samples(&pool, 0, now + 1).unwrap();
        assert_eq!(rows.len(), 1);
        assert_eq!(rows[0].step_secs, STEP);
        assert_eq!(rows[0].cpu_kroma, 7.0);
    }
}
