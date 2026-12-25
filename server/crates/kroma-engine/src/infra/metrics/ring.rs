use std::collections::{HashMap, VecDeque};

use kroma_primitives::now_secs;

use crate::process_started;

use super::mean::Mean;
use super::snapshot::{Means, Series, Snapshot};

use super::{HISTORY, SAMPLE_INTERVAL};

#[derive(Default)]
pub(super) struct Ring {
    points: VecDeque<Means>,
    by_pid: HashMap<u32, f32>,
    current: Snapshot,
}

impl Ring {
    pub(super) fn push(&mut self, current: Snapshot, point: Means, by_pid: HashMap<u32, f32>) {
        if self.points.len() == HISTORY {
            self.points.pop_front();
        }
        self.points.push_back(point);
        self.by_pid = by_pid;
        self.current = current;
    }

    pub(super) fn live(&self) -> Snapshot {
        let step_secs = SAMPLE_INTERVAL.as_secs() as i64;
        let (mut series, mut mean) = (Series::default(), Mean::default());
        for point in &self.points {
            series.push(*point);
            mean.add(*point, 1.0);
        }
        Snapshot {
            uptime_secs: process_started().elapsed().as_secs(),
            sample_interval_ms: SAMPLE_INTERVAL.as_millis() as u64,
            step_secs,
            started_at: now_secs() - self.points.len().saturating_sub(1) as i64 * step_secs,
            means: mean.get().unwrap_or_default(),
            series,
            complete: true,
            ..self.current.clone()
        }
    }

    pub(super) fn process_cpu(&self, pid: u32) -> Option<f32> {
        self.by_pid.get(&pid).copied()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::infra::metrics::Range;

    fn ring_of(levels: impl IntoIterator<Item = f64>) -> Ring {
        let mut ring = Ring::default();
        for level in levels {
            ring.push(Snapshot::default(), Means::level(level), HashMap::new());
        }
        ring
    }

    #[test]
    fn the_live_window_reports_the_interval_the_sampler_really_runs_at() {
        let live = Ring::default().live();

        assert_eq!(live.sample_interval_ms, SAMPLE_INTERVAL.as_millis() as u64);
        assert_eq!(live.step_secs, 3);
        assert_eq!(live.range, Range::Live);
        assert!(live.complete);
    }

    #[test]
    fn the_ring_keeps_only_its_own_length() {
        let ring = ring_of((0..HISTORY + 20).map(|i| i as f64));

        let live = ring.live();

        assert_eq!(live.series.cpu_kroma.len(), HISTORY);
        assert_eq!(live.series.cpu_kroma[0], 20.0);
    }

    #[test]
    fn the_footer_means_the_ring_on_screen() {
        let ring = ring_of([10.0, 20.0, 60.0]);

        let live = ring.live();

        assert_eq!(live.means.values(), Means::level(30.0).values());
        assert_eq!(now_secs() - live.started_at, 6);
        assert_eq!(now_secs() - Ring::default().live().started_at, 0);
    }

    #[test]
    fn one_childs_cost_can_be_read_back_by_its_pid() {
        let mut ring = Ring::default();

        ring.push(
            Snapshot::default(),
            Means::default(),
            HashMap::from([(4242, 87.5)]),
        );

        assert_eq!(ring.process_cpu(4242), Some(87.5));
        assert_eq!(ring.process_cpu(1), None);
    }

    #[test]
    fn the_media_share_is_kept_beside_the_tree_it_belongs_to() {
        let mut ring = Ring::default();

        ring.push(
            Snapshot {
                cpu_kroma: 62.0,
                cpu_media: 58.0,
                media_procs: 2,
                ..Snapshot::default()
            },
            Means::level(58.0),
            HashMap::new(),
        );

        let live = ring.live();
        assert_eq!(live.cpu_media, 58.0);
        assert_eq!(live.media_procs, 2);
        assert_eq!(live.series.cpu_media, vec![29.0]);
    }
}
