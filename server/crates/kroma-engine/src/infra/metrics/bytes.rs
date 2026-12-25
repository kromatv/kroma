use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Arc;

#[derive(Clone, Default)]
pub(super) struct Bytes {
    pub(super) lan: Arc<AtomicU64>,
    pub(super) wan: Arc<AtomicU64>,
}

impl Bytes {
    pub(super) fn sink(&self, is_lan: bool) -> ByteSink {
        ByteSink(Some(if is_lan {
            self.lan.clone()
        } else {
            self.wan.clone()
        }))
    }

    pub(super) fn read(&self) -> (u64, u64) {
        (
            self.lan.load(Ordering::Relaxed),
            self.wan.load(Ordering::Relaxed),
        )
    }
}

/// A cheap, cloneable handle a streaming response adds its delivered bytes to.
/// An empty sink (`ByteSink::none`) is a no-op, for byte streams that shouldn't
/// count toward media bandwidth (e.g. UI theme songs).
#[derive(Clone, Default)]
pub struct ByteSink(Option<Arc<AtomicU64>>);

impl ByteSink {
    pub fn none() -> Self {
        ByteSink(None)
    }

    pub fn add(&self, n: u64) {
        if let Some(c) = &self.0 {
            c.fetch_add(n, Ordering::Relaxed);
        }
    }
}

impl kroma_media::ByteMeter for ByteSink {
    fn add(&self, bytes: u64) {
        ByteSink::add(self, bytes);
    }
}

/// Reads how fast [`Bytes`] grows.
pub(super) struct Meter {
    bytes: Bytes,
    read: (u64, u64),
}

impl Meter {
    pub(super) fn new(bytes: Bytes) -> Self {
        Self {
            read: bytes.read(),
            bytes,
        }
    }

    /// Megabits a second sent to the home network and beyond it, over the
    /// `secs` since this was last asked.
    pub(super) fn speeds(&mut self, secs: f64) -> (f64, f64) {
        let (lan, wan) = std::mem::replace(&mut self.read, self.bytes.read());
        (
            mbps(self.read.0.wrapping_sub(lan), secs),
            mbps(self.read.1.wrapping_sub(wan), secs),
        )
    }
}

fn mbps(bytes: u64, secs: f64) -> f64 {
    if secs > 0.0 {
        bytes as f64 * 8.0 / secs / 1_000_000.0
    } else {
        0.0
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_speed_is_what_was_sent_since_the_last_time_it_was_asked() {
        let bytes = Bytes::default();
        bytes.sink(true).add(9_000_000);
        let mut meter = Meter::new(bytes.clone());

        bytes.sink(true).add(1_000_000);
        bytes.sink(false).add(3_000_000);
        assert_eq!(meter.speeds(2.0), (4.0, 12.0));

        bytes.sink(true).add(500_000);
        assert_eq!(meter.speeds(1.0), (4.0, 0.0));
        assert_eq!(meter.speeds(0.0), (0.0, 0.0), "no time has passed");
    }

    #[test]
    fn a_sink_routes_bytes_to_the_counter_its_network_class_names() {
        let bytes = Bytes::default();

        bytes.sink(true).add(1_000);
        bytes.sink(true).add(500);
        bytes.sink(false).add(200);

        assert_eq!(bytes.read(), (1_500, 200));
    }

    #[test]
    fn an_empty_sink_counts_nowhere() {
        ByteSink::none().add(9_999);
        ByteSink::default().add(9_999);
    }
}
