use anyhow::{bail, Result};

use super::run::Run;
use crate::mp4::track::Sample;

const MAX_SAMPLES: usize = 2_000_000;

#[derive(Default)]
pub(super) struct Timeline {
    pub(super) start: u64,
    pub(super) samples: Vec<Sample>,
    next: Option<u64>,
}

impl Timeline {
    pub(super) fn align(&mut self, decode: u64) {
        match self.next {
            None => self.start = decode,
            Some(expected) if decode > expected => self.stretch_last(decode - expected),
            Some(_) => return,
        }
        self.next = Some(decode);
    }

    pub(super) fn append(&mut self, mut run: Run<'_>, start: u64) -> Result<u64> {
        if run.count > MAX_SAMPLES - self.samples.len() {
            bail!("more samples than this remuxer takes");
        }
        let mut position = start;
        for _ in 0..run.count {
            let sample = run.next_sample(position)?;
            position += u64::from(sample.size);
            self.push(sample);
        }
        Ok(position)
    }

    fn push(&mut self, sample: Sample) {
        self.next = self.next.map(|next| next + u64::from(sample.duration));
        self.samples.push(sample);
    }

    fn stretch_last(&mut self, gap: u64) {
        if let Some(last) = self.samples.last_mut() {
            let gap = u32::try_from(gap).unwrap_or(0);
            last.duration = last.duration.saturating_add(gap);
        }
    }
}
