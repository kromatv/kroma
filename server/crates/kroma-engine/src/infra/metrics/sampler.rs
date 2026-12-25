use std::time::Instant;

use kroma_primitives::now_secs;
use sysinfo::System;

use super::bytes::Meter;
use super::rollup::{self, Rollup};
use super::snapshot::{Means, Snapshot};
use super::tree::{Tree, Usage};

use super::{Metrics, SAMPLE_INTERVAL};

pub(super) fn run(metrics: Metrics) {
    let mut sampler = Sampler::new(metrics);
    loop {
        let point = sampler.sample();
        sampler.persist(now_secs(), point);
        std::thread::sleep(SAMPLE_INTERVAL);
    }
}

struct Sampler {
    metrics: Metrics,
    sys: System,
    cores: usize,
    tree: Tree,
    meter: Meter,
    sampled_at: Instant,
    rollup: Rollup,
}

impl Sampler {
    fn new(metrics: Metrics) -> Self {
        let mut sys = System::new();
        sys.refresh_cpu_all();
        Self {
            cores: sys.cpus().len().max(1),
            sys,
            tree: Tree::new(),
            meter: Meter::new(metrics.bytes.clone()),
            sampled_at: Instant::now(),
            rollup: Rollup::default(),
            metrics,
        }
    }

    fn sample(&mut self) -> Means {
        self.sys.refresh_cpu_usage();
        self.sys.refresh_memory();
        let usage = self.tree.sample(&mut self.sys, self.cores as f32);
        let secs = std::mem::replace(&mut self.sampled_at, Instant::now()).elapsed();
        let (bw_local, bw_remote) = self.meter.speeds(secs.as_secs_f64());
        let ram_total = self.ram_total();
        let point = Means {
            cpu_kroma: usage.cpu,
            cpu_system: self.sys.global_cpu_usage(),
            cpu_media: usage.children_cpu,
            ram_kroma: percent(usage.ram_bytes, ram_total),
            ram_system: percent(self.sys.used_memory(), ram_total),
            bw_local,
            bw_remote,
        };
        let current = self.snapshot(&usage, point);
        self.metrics.push(current, point, usage.by_pid);
        point
    }

    fn snapshot(&self, usage: &Usage, point: Means) -> Snapshot {
        Snapshot {
            cpu_kroma: point.cpu_kroma,
            cpu_system: point.cpu_system,
            cpu_media: point.cpu_media,
            media_procs: usage.children,
            ram_kroma_bytes: usage.ram_bytes,
            ram_used_bytes: self.sys.used_memory(),
            ram_total_bytes: self.ram_total(),
            bw_local_mbps: point.bw_local,
            bw_remote_mbps: point.bw_remote,
            cores: self.cores,
            ..Snapshot::default()
        }
    }

    fn ram_total(&self) -> u64 {
        self.sys.total_memory().max(1)
    }

    fn persist(&mut self, now: i64, point: Means) {
        let Some(closed) = self.rollup.add(now, point) else {
            return;
        };
        let store = &self.metrics.store;
        let stored = crate::db::retry_busy(&crate::db::BUSY_RETRY_MS, || {
            crate::db::record_metric_sample(store, &closed)
        });
        if let Err(e) = stored {
            tracing::warn!(error = %e, "metrics sample not stored");
            return;
        }
        if rollup::fold_due(closed.at) {
            if let Err(e) = rollup::fold(store, closed.at) {
                tracing::warn!(error = %e, "metrics retention pass failed");
            }
        }
    }
}

fn percent(part: u64, whole: u64) -> f32 {
    part as f32 / whole as f32 * 100.0
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::metric_samples;
    use crate::infra::metrics::HOUR;

    fn sampler() -> (Sampler, kroma_db::testing::TempPool) {
        let pool = kroma_db::testing::temp_pool("sampler");
        (Sampler::new(Metrics::new((*pool).clone())), pool)
    }

    #[test]
    fn a_sample_is_what_the_dashboard_shows_and_the_point_its_charts_draw() {
        let (mut sampler, _pool) = sampler();
        sampler.metrics.sink(true).add(5_000_000);

        let point = sampler.sample();

        let live = sampler.metrics.snapshot();
        assert_eq!(live.means.values(), point.values());
        assert_eq!(
            (live.cpu_kroma, live.bw_local_mbps),
            (point.cpu_kroma, point.bw_local)
        );
        assert!(live.bw_local_mbps > 0.0 && live.bw_remote_mbps == 0.0);
        assert!(live.ram_kroma_bytes > 0 && live.ram_kroma_bytes < live.ram_total_bytes);
        assert_eq!(
            point.ram_system,
            percent(live.ram_used_bytes, live.ram_total_bytes)
        );
        assert_eq!(percent(1, 4), 25.0);
        assert!(live.cores >= 1);
    }

    #[test]
    fn a_minute_is_stored_once_it_has_passed_and_the_old_ones_are_folded_every_hour() {
        let (mut sampler, pool) = sampler();
        let noon = 1_000 * HOUR;
        let two_days_ago = noon - 48 * HOUR;
        for minute in 0..5 {
            crate::db::record_metric_sample(
                &pool,
                &Means::level(2.0).stored(two_days_ago + minute * 60, 60),
            )
            .unwrap();
        }

        let stored = |from: i64, to: i64| metric_samples(&pool, from, to).unwrap();
        sampler.persist(noon - 60, Means::level(1.0));
        sampler.persist(noon - 1, Means::level(3.0));
        assert_eq!(stored(noon - 60, noon + HOUR).len(), 0);

        sampler.persist(noon, Means::level(9.0));
        let minute = &stored(noon - 60, noon + HOUR)[0];
        assert_eq!((minute.at, minute.bw_local), (noon - 60, 10.0));
        assert_eq!(stored(two_days_ago, two_days_ago + HOUR).len(), 5);

        sampler.persist(noon + 60, Means::level(9.0));
        assert_eq!(stored(two_days_ago, two_days_ago + HOUR).len(), 1);
    }
}
