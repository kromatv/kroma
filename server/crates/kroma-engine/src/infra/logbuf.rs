//! In-memory ring buffer of recent log lines, fed by the core's tracing layer
//! and by each module's log lines. Process-global because the tracing
//! layer is installed before any state exists.

use std::collections::{BTreeSet, VecDeque};
use std::sync::Mutex;

use kroma_primitives::now_ms;

const CAPACITY: usize = 5000;

const INFO: usize = 2;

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

pub static LOG_BUFFER: LogBuffer = LogBuffer::new();

struct Line<'a> {
    level: &'a str,
    target: &'a str,
    source: &'a str,
    message: &'a str,
}

pub struct LogBuffer {
    inner: Mutex<VecDeque<LogEntry>>,
}

impl LogBuffer {
    const fn new() -> Self {
        Self {
            inner: Mutex::new(VecDeque::new()),
        }
    }

    fn push(&self, line: &Line) {
        let mut buf = self.inner.lock().unwrap();
        let seq = buf.back().map_or(1, |last| last.seq + 1);
        if buf.len() == CAPACITY {
            buf.pop_front();
        }
        buf.push_back(LogEntry {
            seq,
            ts: now_ms(),
            level: line.level.to_lowercase(),
            target: line.target.to_string(),
            source: line.source.to_string(),
            message: line.message.to_string(),
        });
    }

    pub fn push_core(&self, level: &str, target: &str, message: &str) {
        self.push(&Line {
            level,
            target,
            source: "core",
            message,
        });
    }

    /// A raw module line (`2026-07-16T07:37:53Z  INFO target: msg`): parses out
    /// the level and drops the leading timestamp, which the entry carries itself.
    pub fn push_module_line(&self, module_id: &str, line: &str) {
        // Modules keep ANSI colour on (their fmt layer never checks where it writes).
        let line = strip_ansi(line);
        let (level, message) = split_level(without_timestamp(line.trim_end()));
        self.push(&Line {
            level,
            target: "",
            source: module_id,
            message,
        });
    }

    /// The last `limit` lines that match `wanted`, the newest last.
    pub fn snapshot(&self, limit: usize, wanted: &Wanted) -> Vec<LogEntry> {
        let text = wanted.text.to_lowercase();
        let buf = self.inner.lock().unwrap();
        let mut out: Vec<LogEntry> = buf
            .iter()
            .rev()
            .filter(|entry| wanted.level.is_none_or(|level| rank(&entry.level) >= rank(level)))
            .filter(|entry| wanted.source.is_none_or(|source| entry.source == source))
            .filter(|entry| {
                [&entry.message, &entry.target, &entry.source]
                    .iter()
                    .any(|said| said.to_lowercase().contains(&text))
            })
            .take(limit)
            .cloned()
            .collect();
        out.reverse();
        out
    }

    pub fn sources(&self) -> BTreeSet<String> {
        let buf = self.inner.lock().unwrap();
        buf.iter().map(|entry| entry.source.clone()).collect()
    }
}

/// Which lines of the buffer are asked for. The default wants them all.
#[derive(Default)]
pub struct Wanted<'a> {
    /// The least serious level.
    pub level: Option<&'a str>,
    pub source: Option<&'a str>,
    /// What the message, the target or the source holds, in any case.
    pub text: &'a str,
}

fn rank(level: &str) -> usize {
    LEVELS
        .iter()
        .position(|(_, name)| *name == level)
        .unwrap_or(INFO)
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
        .unwrap_or((LEVELS[INFO].1, line))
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
        let got = buf.snapshot(10, &Wanted::default());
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
        let got = buf.snapshot(10, &Wanted::default());
        assert_eq!(got[0].level, "info");
        assert_eq!(
            got[0].message,
            "kroma_module_runtime: module process starting module=tv.kroma.remote"
        );
    }

    #[test]
    fn a_reader_is_shown_the_newest_lines_that_match_oldest_first() {
        let buf = LogBuffer::new();
        buf.push_module_line("vpn", "DEBUG asking the tracker");
        buf.push_core("INFO", "kroma::scan", "found a film");
        buf.push_core("WARN", "kroma::scan", "slow disk");
        buf.push_module_line("torrents", "ERROR broken PIPE");
        let shown = |limit: usize, wanted: Wanted| -> Vec<u64> {
            buf.snapshot(limit, &wanted).iter().map(|entry| entry.seq).collect()
        };
        let level = |level| Wanted { level: Some(level), ..Wanted::default() };
        let text = |text| Wanted { text, ..Wanted::default() };

        assert_eq!(shown(10, Wanted::default()), [1, 2, 3, 4]);
        assert_eq!(shown(2, Wanted::default()), [3, 4]);
        assert_eq!(shown(10, level("debug")), [1, 2, 3, 4]);
        assert_eq!(shown(10, level("info")), [2, 3, 4]);
        assert_eq!(shown(10, level("louder")), [2, 3, 4], "a level nobody knows is information");
        assert_eq!(shown(10, level("warn")), [3, 4]);
        assert_eq!(shown(10, level("error")), [4]);
        assert_eq!(shown(10, Wanted { source: Some("core"), ..Wanted::default() }), [2, 3]);
        assert_eq!(shown(10, text("broken pipe")), [4]);
        assert_eq!(shown(10, text("KROMA::")), [2, 3]);
        assert_eq!(shown(10, text("Vpn")), [1]);
        assert_eq!(buf.sources().into_iter().collect::<Vec<_>>(), ["core", "torrents", "vpn"]);
    }

    #[test]
    fn capacity_evicts_oldest() {
        let buf = LogBuffer::new();
        for i in 0..(CAPACITY + 10) {
            buf.push_module_line("m", &format!("INFO line {i}"));
        }
        let got = buf.snapshot(usize::MAX, &Wanted::default());
        assert_eq!(got.len(), CAPACITY);
        assert_eq!((got[0].seq, got[0].message.as_str()), (11, "line 10"));
    }

    fn read(line: &str) -> (String, String) {
        let buf = LogBuffer::new();
        buf.push_module_line("m", line);
        let entry = buf.snapshot(1, &Wanted::default()).remove(0);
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
