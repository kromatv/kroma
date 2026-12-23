use serde_json::{json, Value};

use super::Query;
use crate::shape::reject;
use crate::{ParsedRelease, Quality, Reject, SizeLimit, Sizes, Target};

pub(super) struct Budget {
    movie: bool,
    runtime_minutes: Option<u32>,
    pub(super) episodes: u32,
}

impl Budget {
    pub(super) fn of(query: &Query, parsed: &ParsedRelease) -> Self {
        let episodes = match (query.target, parsed.episode, parsed.episode_end) {
            (Target::Episode { .. }, Some(first), Some(last)) => last.saturating_sub(first) + 1,
            (target, _, _) => target.episode_count(),
        };
        Self {
            movie: matches!(query.target, Target::Movie { .. }),
            runtime_minutes: query.runtime_minutes,
            episodes,
        }
    }

    pub(super) fn check_size(
        &self,
        size_bytes: Option<u64>,
        quality: Quality,
        sizes: &Sizes,
    ) -> Result<Option<u64>, Reject> {
        let Some(limit) = sizes.limit(quality, self.movie) else {
            return Ok(None);
        };
        let minutes = self.minutes(sizes);
        match size_bytes {
            Some(size) => check_known_size(size, limit, minutes)?,
            None => check_unknown_size(limit, minutes)?,
        }
        Ok(limit.preferred.map(|rate| bytes_in(rate, minutes)))
    }

    fn minutes(&self, sizes: &Sizes) -> f64 {
        let fallback = if self.movie {
            sizes.movie_runtime
        } else {
            sizes.episode_runtime
        };
        f64::from(self.runtime_minutes.unwrap_or(fallback).max(1) * self.episodes)
    }
}

const MB: f64 = 1_048_576.0;

fn bytes_in(mb_per_minute: f64, minutes: f64) -> u64 {
    (mb_per_minute * minutes * MB) as u64
}

fn check_known_size(size: u64, limit: &SizeLimit, minutes: f64) -> Result<(), Reject> {
    let rate = size as f64 / MB / minutes;
    if rate < limit.min {
        let floor = bytes_in(limit.min, minutes);
        return Err(reject(
            "too-small",
            format!("{} < {}", gb(size), gb(floor)),
            size_params(size, floor),
        ));
    }
    if let Some(max) = limit.max.filter(|max| rate > *max) {
        let ceiling = bytes_in(max, minutes);
        return Err(reject(
            "too-big",
            format!("{} > {}", gb(size), gb(ceiling)),
            size_params(size, ceiling),
        ));
    }
    Ok(())
}

fn check_unknown_size(limit: &SizeLimit, minutes: f64) -> Result<(), Reject> {
    let bound = limit.max.or((limit.min > 0.0).then_some(limit.min));
    let Some(rate) = bound else {
        return Ok(());
    };
    let limit_bytes = bytes_in(rate, minutes);
    Err(reject(
        "size-unknown",
        format!(
            "size not reported, so the {} limit cannot be checked",
            gb(limit_bytes)
        ),
        [("limitBytes", json!(limit_bytes))],
    ))
}

fn size_params(size: u64, limit: u64) -> [(&'static str, Value); 2] {
    [("sizeBytes", json!(size)), ("limitBytes", json!(limit))]
}

fn gb(bytes: u64) -> String {
    format!("{:.1} GB", bytes as f64 / 1_073_741_824.0)
}
