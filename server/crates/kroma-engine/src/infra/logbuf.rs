//! In-memory ring buffer of recent log lines, fed by the core's tracing layer
//! and by each module's log lines. Process-global because the tracing
//! layer is installed before any state exists.

use std::collections::VecDeque;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{LazyLock, Mutex};

use kroma_primitives::now_ms;

const CAPACITY: usize = 5000;

const LEVELS: [(&str, &str); 5] = [
    ("TRACE", "trace"),
    ("DEBUG", "debug"),
    ("INFO", "info"),
    ("WARN", "warn"),
    ("ERROR", "error"),
];

#[derive(Debug, Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LogEntry {
    // Stamped by the buffer on push: two lines can share a millisecond, a
    // source and a message, so nothing else in here tells them apart.
    pub seq: u64,
    pub ts: i64,
    pub level: String,
    // Empty for module lines: their target stays in the message.
    pub target: String,
    pub source: String,
    pub message: String,
}

pub static LOG_BUFFER: LazyLock<LogBuffer> = LazyLock::new(LogBuffer::new);

pub struct LogBuffer {
    inner: Mutex<VecDeque<LogEntry>>,
    next: AtomicU64,
}

impl LogBuffer {
    fn new() -> Self {
        Self {
            inner: Mutex::new(VecDeque::with_capacity(CAPACITY)),
            next: AtomicU64::new(1),
        }
    }

    pub fn push(&self, mut entry: LogEntry) {
        entry.seq = self.next.fetch_add(1, Ordering::Relaxed);
        let mut buf = self.inner.lock().unwrap();
        if buf.len() == CAPACITY {
            buf.pop_front();
        }
        buf.push_back(entry);
    }

    pub fn push_core(&self, level: &str, target: &str, message: String) {
        self.push(LogEntry {
            seq: 0,
            ts: now_ms(),
            level: level.to_lowercase(),
            target: target.to_string(),
            source: "core".to_string(),
            message,
        });
    }

    /// A raw module line (`2026-07-16T07:37:53Z  INFO target: msg`): parses out
    /// the level and drops the leading timestamp, which the entry carries itself.
    pub fn push_module_line(&self, module_id: &str, line: &str) {
        // Modules keep ANSI colour on (their fmt layer never checks where it writes).
        let line = strip_ansi(line);
        let (level, message) = split_level(without_timestamp(line.trim_end()));
        self.push(LogEntry {
            seq: 0,
            ts: now_ms(),
            level: level.to_string(),
            target: String::new(),
            source: module_id.to_string(),
            message: message.to_string(),
        });
    }

    /// Newest-last snapshot matching the filters. `q` is a case-insensitive
    /// substring over message + target + source.
    pub fn snapshot(
        &self,
        limit: usize,
        level: Option<&str>,
        source: Option<&str>,
        q: Option<&str>,
    ) -> Vec<LogEntry> {
        let min_rank = level.map(level_rank);
        let q = q.map(str::to_lowercase).filter(|s| !s.is_empty());
        let buf = self.inner.lock().unwrap();
        let mut out: Vec<LogEntry> = buf
            .iter()
            .rev()
            .filter(|e| min_rank.is_none_or(|min| level_rank(&e.level) >= min))
            .filter(|e| source.is_none_or(|s| e.source == s))
            .filter(|e| {
                q.as_deref().is_none_or(|q| {
                    e.message.to_lowercase().contains(q)
                        || e.target.to_lowercase().contains(q)
                        || e.source.to_lowercase().contains(q)
                })
            })
            .take(limit)
            .cloned()
            .collect();
        out.reverse();
        out
    }

    pub fn sources(&self) -> Vec<String> {
        let buf = self.inner.lock().unwrap();
        let mut out: Vec<String> = buf.iter().map(|e| e.source.clone()).collect();
        out.sort();
        out.dedup();
        out
    }
}

fn level_rank(level: &str) -> u8 {
    match level {
        "trace" => 0,
        "debug" => 1,
        "warn" => 3,
        "error" => 4,
        _ => 2, // info
    }
}

fn without_timestamp(line: &str) -> &str {
    let told = line.trim_start();
    let (first, rest) = told.split_once(char::is_whitespace).unwrap_or((told, ""));
    if first.contains('T') && (first.ends_with('Z') || first.contains('+')) {
        rest.trim_start()
    } else {
        line
    }
}

fn split_level(line: &str) -> (&'static str, &str) {
    LEVELS
        .into_iter()
        .find_map(|(name, level)| Some((level, line.strip_prefix(name)?.trim_start())))
        .unwrap_or(("info", line))
}

fn strip_ansi(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    let mut chars = s.chars().peekable();
    while let Some(c) = chars.next() {
        if c != '\x1b' {
            out.push(c);
        } else if chars.peek() == Some(&'[') {
            chars.find(char::is_ascii_alphabetic);
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn module_line_parses_level_and_strips_timestamp() {
        let buf = LogBuffer::new();
        buf.push_module_line("tv.kroma.vpn", "2026-07-16T07:39:03.457400Z  WARN kroma_vpn: wireguard bridge exited; restarting in 5s");
        let got = buf.snapshot(10, None, None, None);
        assert_eq!(got.len(), 1);
        assert_eq!(got[0].level, "warn");
        assert_eq!(got[0].source, "tv.kroma.vpn");
        assert_eq!(
            got[0].message,
            "kroma_vpn: wireguard bridge exited; restarting in 5s"
        );
    }

    #[test]
    fn module_line_scrubs_ansi() {
        let buf = LogBuffer::new();
        buf.push_module_line(
            "tv.kroma.remote",
            "\x1b[2m2026-07-16T07:58:29.127560Z\x1b[0m \x1b[32m INFO\x1b[0m \x1b[2mkroma_module_runtime\x1b[0m\x1b[2m:\x1b[0m module process starting \x1b[3mmodule\x1b[0m\x1b[2m=\x1b[0mtv.kroma.remote",
        );
        let got = buf.snapshot(10, None, None, None);
        assert_eq!(got[0].level, "info");
        assert_eq!(
            got[0].message,
            "kroma_module_runtime: module process starting module=tv.kroma.remote"
        );
    }

    #[test]
    fn level_filter_is_a_minimum() {
        let buf = LogBuffer::new();
        buf.push_module_line("m", "INFO fine");
        buf.push_module_line("m", "WARN uh oh");
        buf.push_module_line("m", "ERROR broken");
        assert_eq!(buf.snapshot(10, Some("warn"), None, None).len(), 2);
        assert_eq!(buf.snapshot(10, Some("error"), None, None).len(), 1);
        assert_eq!(buf.snapshot(10, None, None, Some("BROKEN")).len(), 1);
    }

    #[test]
    fn capacity_evicts_oldest() {
        let buf = LogBuffer::new();
        for i in 0..(CAPACITY + 10) {
            buf.push_module_line("m", &format!("INFO line {i}"));
        }
        let got = buf.snapshot(usize::MAX, None, None, None);
        assert_eq!(got.len(), CAPACITY);
        assert!(got[0].message.ends_with("line 10"));
    }

    fn read(line: &str) -> (String, String) {
        let buf = LogBuffer::new();
        buf.push_module_line("m", line);
        let entry = buf.snapshot(1, None, None, None).remove(0);
        (entry.level, entry.message)
    }

    fn told(level: &str, message: &str) -> (String, String) {
        (level.to_string(), message.to_string())
    }

    #[test]
    fn every_level_a_module_writes_is_read_and_taken_off_the_message() {
        let lines = ["TRACE", "DEBUG", "INFO", "WARN", "ERROR"];

        let read = lines.map(|level| read(&format!("{level} here")));

        let levels = ["trace", "debug", "info", "warn", "error"];
        assert_eq!(read, levels.map(|level| told(level, "here")));
    }

    #[test]
    fn a_line_with_no_level_is_information_and_kept_whole() {
        assert_eq!(read("The door is open"), told("info", "The door is open"));
        assert_eq!(read(""), told("info", ""));
        assert_eq!(read("panicked at ERROR"), told("info", "panicked at ERROR"));
    }

    #[test]
    fn a_timestamp_with_an_offset_is_taken_off_and_a_word_that_only_looks_like_one_is_not() {
        let offset = read("2026-07-16T07:39:03+02:00 ERROR gone");
        let word = read("Two+Three WARN");
        let bare = read("2026-07-16 ERROR gone");

        assert_eq!(offset, told("error", "gone"));
        assert_eq!(word, told("warn", ""));
        assert_eq!(bare, told("info", "2026-07-16 ERROR gone"));
    }

    #[test]
    fn a_line_written_further_in_loses_its_timestamp_whole_and_keeps_its_place_without_one() {
        assert_eq!(read("   2026-07-16T07:39:03Z  WARN slow"), told("warn", "slow"));
        assert_eq!(read("   Té€Z"), told("info", ""));
        assert_eq!(read("   at frame 3"), told("info", "   at frame 3"));
    }

    #[test]
    fn an_escape_that_opens_no_sequence_is_dropped_and_its_text_kept() {
        assert_eq!(read("INFO a\x1bb"), told("info", "ab"));
        assert_eq!(read("INFO cut\x1b[31"), told("info", "cut"));
    }
}
