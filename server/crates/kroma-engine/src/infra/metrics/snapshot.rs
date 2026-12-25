use serde::Serialize;

use super::range::Range;
use crate::db::MetricSample;

#[derive(Clone, Copy, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Means {
    pub cpu_kroma: f32,
    pub cpu_system: f32,
    pub cpu_media: f32,
    pub ram_kroma: f32,
    pub ram_system: f32,
    pub bw_local: f64,
    pub bw_remote: f64,
}

impl Means {
    pub(super) fn values(self) -> [f64; 7] {
        [
            self.cpu_kroma.into(),
            self.cpu_system.into(),
            self.cpu_media.into(),
            self.ram_kroma.into(),
            self.ram_system.into(),
            self.bw_local,
            self.bw_remote,
        ]
    }

    pub(super) fn of(
        [
            cpu_kroma,
            cpu_system,
            cpu_media,
            ram_kroma,
            ram_system,
            bw_local,
            bw_remote,
        ]: [f64; 7],
    ) -> Self {
        Self {
            cpu_kroma: cpu_kroma as f32,
            cpu_system: cpu_system as f32,
            cpu_media: cpu_media as f32,
            ram_kroma: ram_kroma as f32,
            ram_system: ram_system as f32,
            bw_local,
            bw_remote,
        }
    }

    pub(super) fn read(sample: &MetricSample) -> Self {
        Self {
            cpu_kroma: sample.cpu_kroma,
            cpu_system: sample.cpu_system,
            cpu_media: sample.cpu_media,
            ram_kroma: sample.ram_kroma,
            ram_system: sample.ram_system,
            bw_local: sample.bw_local,
            bw_remote: sample.bw_remote,
        }
    }

    pub(super) fn stored(self, at: i64, step_secs: i64) -> MetricSample {
        MetricSample {
            at,
            step_secs,
            cpu_kroma: self.cpu_kroma,
            cpu_system: self.cpu_system,
            cpu_media: self.cpu_media,
            ram_kroma: self.ram_kroma,
            ram_system: self.ram_system,
            bw_local: self.bw_local,
            bw_remote: self.bw_remote,
        }
    }

    #[cfg(test)]
    pub(super) fn level(level: f64) -> Self {
        Self::of([1.0, 2.0, 0.5, 3.0, 4.0, 5.0, 6.0].map(|share| share * level))
    }
}

/// Time-series history (oldest → newest). Percentages are 0..100.
#[derive(Clone, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Series {
    pub cpu_kroma: Vec<f32>,
    pub cpu_system: Vec<f32>,
    pub cpu_media: Vec<f32>,
    pub ram_kroma: Vec<f32>,
    pub ram_system: Vec<f32>,
    pub bw_local: Vec<f64>,
    pub bw_remote: Vec<f64>,
}

impl Series {
    pub(super) fn push(&mut self, point: Means) {
        self.cpu_kroma.push(point.cpu_kroma);
        self.cpu_system.push(point.cpu_system);
        self.cpu_media.push(point.cpu_media);
        self.ram_kroma.push(point.ram_kroma);
        self.ram_system.push(point.ram_system);
        self.bw_local.push(point.bw_local);
        self.bw_remote.push(point.bw_remote);
    }
}

/// A point-in-time metrics snapshot plus the history series over `range`.
#[derive(Clone, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Snapshot {
    /// The whole process tree, not the server process alone.
    pub cpu_kroma: f32,
    pub cpu_system: f32,
    /// What the ffmpeg children alone are costing, out of `cpu_kroma`.
    pub cpu_media: f32,
    pub media_procs: usize,
    pub ram_kroma_bytes: u64,
    pub ram_used_bytes: u64,
    pub ram_total_bytes: u64,
    pub bw_local_mbps: f64,
    pub bw_remote_mbps: f64,
    pub uptime_secs: u64,
    pub cores: usize,
    pub sample_interval_ms: u64,
    pub series: Series,
    pub range: Range,
    pub started_at: i64,
    pub step_secs: i64,
    pub means: Means,
    /// False where the record does not cover the whole window, so a client says
    /// the server has not been running that long rather than drawing zeroes.
    pub complete: bool,
}
