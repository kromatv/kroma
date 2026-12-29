//! Low-level, dependency-light primitives shared across the server's layers:
//! monotonic-ish wall-clock timestamps, stable short hashes, and random tokens.
//! `services::{jobs::now_ms, scan::{now_iso8601, short_hash}, auth::random_*}`
//! re-export these for backwards compatibility.

pub mod external_subtitles;
pub mod folders;
pub mod input;
pub mod language;
pub mod pcm;
pub mod video;

use std::fs::{File, Metadata};
use std::path::Path;
use std::time::{SystemTime, UNIX_EPOCH};

use sha2::{Digest, Sha256};
use time::format_description::well_known::Rfc3339;
use time::OffsetDateTime;

/// Current time as epoch milliseconds (UTC instant).
pub fn now_ms() -> i64 {
    (OffsetDateTime::now_utc().unix_timestamp_nanos() / 1_000_000) as i64
}

/// Current time as epoch seconds (UTC instant).
pub fn now_secs() -> i64 {
    now_ms() / 1000
}

/// `at` as epoch milliseconds, the unit [`now_ms`] counts in. A time before the
/// epoch is 0.
pub fn epoch_ms(at: SystemTime) -> i64 {
    at.duration_since(UNIX_EPOCH).map_or(0, |since| {
        i64::try_from(since.as_millis()).unwrap_or(i64::MAX)
    })
}

/// When a file last changed, in epoch milliseconds. 0 on a disk that keeps no
/// date.
pub fn changed_ms(file: &Metadata) -> i64 {
    file.modified().map(epoch_ms).unwrap_or_default()
}

/// When a file last changed, in epoch seconds, as [`changed_ms`] says it.
pub fn changed_secs(file: &Metadata) -> i64 {
    changed_ms(file) / 1000
}

/// What tells the file at `path` from any other and from itself before a
/// change: its path, its size and its date. `None` when it cannot be read.
pub fn file_stamp(path: &Path) -> Option<String> {
    let meta = std::fs::metadata(path).ok()?;
    let changed = meta.modified().ok()?.duration_since(UNIX_EPOCH).ok()?;
    Some(format!(
        "{}|{}|{}",
        path.display(),
        meta.len(),
        changed.as_nanos()
    ))
}

const EPOCH_ISO8601: &str = "1970-01-01T00:00:00Z";

/// Current time as an RFC3339 / ISO8601 string (UTC).
pub fn now_iso8601() -> String {
    rfc3339(OffsetDateTime::now_utc())
}

/// `secs`, epoch seconds, as the RFC3339 string [`now_iso8601`] writes. A time
/// no calendar holds is the epoch.
pub fn iso8601_of_secs(secs: i64) -> String {
    OffsetDateTime::from_unix_timestamp(secs).map_or_else(|_| EPOCH_ISO8601.to_string(), rfc3339)
}

fn rfc3339(at: OffsetDateTime) -> String {
    at.format(&Rfc3339)
        .unwrap_or_else(|_| EPOCH_ISO8601.to_string())
}

/// The first `most` characters of `text`, then `…` when it had more.
pub fn excerpt(text: &str, most: usize) -> String {
    match text.char_indices().nth(most) {
        Some((end, _)) => format!("{}…", &text[..end]),
        None => text.to_string(),
    }
}

/// Lowercase hex SHA-256 of `input`, all 64 characters.
pub fn sha256_hex(input: &str) -> String {
    let mut hasher = Sha256::new();
    hasher.update(input.as_bytes());
    hex::encode(hasher.finalize())
}

/// `hex(sha256(input))[..16]` stable, short, collision-resistant enough.
pub fn short_hash(input: &str) -> String {
    sha256_hex(input)[..16].to_string()
}

/// Lowercase hex SHA-256 of the file at `path`, streamed rather than read whole.
pub fn sha256_file(path: &Path) -> std::io::Result<String> {
    let mut hasher = Sha256::new();
    std::io::copy(&mut File::open(path)?, &mut hasher)?;
    Ok(hex::encode(hasher.finalize()))
}

/// `n` cryptographically-secure random bytes, read from the OS CSPRNG
/// (`/dev/urandom`, falling back to `/dev/random`).
///
/// No algorithmic fallback: every session token and password salt derives
/// from this, so a clock-seeded stand-in would let an attacker who can
/// estimate the generation time brute-force the seed. We panic instead of
/// minting predictable secrets.
#[cfg(target_family = "wasm")]
pub fn random_bytes(n: usize) -> Vec<u8> {
    let mut buf = vec![0u8; n];
    getrandom::fill(&mut buf).expect("kroma-primitives: the host's random source is unavailable");
    buf
}

/// See the `wasm` twin above: in a component there is no `/dev/urandom`, and the
/// host's `wasi:random` is the same CSPRNG.
#[cfg(not(target_family = "wasm"))]
pub fn random_bytes(n: usize) -> Vec<u8> {
    read_first([Path::new("/dev/urandom"), Path::new("/dev/random")], n)
        .expect("kroma-primitives: OS CSPRNG unavailable; refusing to generate insecure randomness")
}

#[cfg(not(target_family = "wasm"))]
fn read_first<'a>(paths: impl IntoIterator<Item = &'a Path>, n: usize) -> Option<Vec<u8>> {
    use std::io::Read;
    paths.into_iter().find_map(|path| {
        let mut buf = vec![0u8; n];
        File::open(path).ok()?.read_exact(&mut buf).ok()?;
        Some(buf)
    })
}

/// A fresh opaque session token: 32 random bytes, hex-encoded (64 chars).
pub fn random_token() -> String {
    hex::encode(random_bytes(32))
}

/// A random `u32` (used to pick Quick Connect numeric codes).
pub fn random_u32() -> u32 {
    u32::from_le_bytes(random_bytes(4).try_into().expect("four random bytes"))
}

/// The shape every self-declared device id must have: 8-64 of
/// `[A-Za-z0-9._-]`. Long enough to be unique per device, narrow enough that a
/// caller cannot smuggle a path segment or a control character through one.
pub fn valid_device_id(id: &str) -> bool {
    (8..=64).contains(&id.len())
        && id
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '_' | '.'))
}

/// A device-supplied label, trimmed to `max` characters with control characters
/// stripped: these are rendered in other people's device pickers, where a raw
/// newline could otherwise forge a line.
pub fn clean_label(s: &str, max: usize) -> String {
    let out: String = s.chars().filter(|c| !c.is_control()).take(max).collect();
    out.trim().to_string()
}

#[cfg(test)]
mod tests {
    use std::time::Duration;

    use super::*;

    #[test]
    fn a_time_reads_as_the_epoch_milliseconds_now_ms_counts_in() {
        let at = UNIX_EPOCH + Duration::from_millis(1_700_000_000_123);

        assert_eq!(epoch_ms(at), 1_700_000_000_123);
    }

    #[test]
    fn an_excerpt_says_when_it_left_something_out() {
        assert_eq!(excerpt("élan", 4), "élan");
        assert_eq!(excerpt("élans", 4), "élan…");
        assert_eq!(excerpt("", 0), "");
    }

    #[test]
    fn now_counts_the_milliseconds_epoch_ms_reads_off_the_clock() {
        let before = epoch_ms(SystemTime::now());

        let now = now_ms();

        assert!(
            (before..before + 1_000).contains(&now),
            "{before} then {now}"
        );
        assert!((before / 1_000..=now_ms() / 1_000).contains(&now_secs()));
    }

    #[test]
    fn now_is_written_as_the_current_instant() {
        let before = epoch_ms(SystemTime::now()) / 1_000;

        let written = now_iso8601();

        let seconds = [before, before + 1].map(|secs| iso8601_of_secs(secs)[..19].to_string());
        assert!(seconds.contains(&written[..19].to_string()), "{written}");
    }

    #[test]
    fn a_time_before_the_epoch_reads_as_zero() {
        let at = UNIX_EPOCH - Duration::from_secs(1);

        assert_eq!(epoch_ms(at), 0);
    }

    #[test]
    fn a_file_is_told_from_itself_before_a_change_by_its_date() {
        let dir = kroma_testing::temp_dir("file-stamp");
        let path = dir.path().join("film");
        let file = File::create(&path).unwrap();
        let changed_at = |ms: u64| {
            file.set_modified(UNIX_EPOCH + Duration::from_millis(ms)).unwrap();
            let meta = file.metadata().unwrap();
            (changed_ms(&meta), changed_secs(&meta), file_stamp(&path).unwrap())
        };

        let first = changed_at(1_700_000_000_123);
        let second = changed_at(1_700_000_001_999);

        let name = path.display();
        assert_eq!(first, (1_700_000_000_123, 1_700_000_000, format!("{name}|0|1700000000123000000")));
        assert_eq!(second, (1_700_000_001_999, 1_700_000_001, format!("{name}|0|1700000001999000000")));
        assert_eq!(file_stamp(&dir.path().join("none")), None);
    }

    #[test]
    fn a_time_in_seconds_is_written_as_its_instant() {
        let written = iso8601_of_secs(1_700_000_000);

        assert_eq!(written, "2023-11-14T22:13:20Z");
    }

    #[test]
    fn a_time_no_calendar_holds_is_written_as_the_epoch() {
        let written = iso8601_of_secs(i64::MAX);

        assert_eq!(written, "1970-01-01T00:00:00Z");
    }

    #[test]
    fn a_time_before_year_zero_is_written_as_the_epoch() {
        let written = iso8601_of_secs(-100_000_000_000);

        assert_eq!(written, "1970-01-01T00:00:00Z");
    }

    #[test]
    fn random_bytes_come_from_the_first_source_that_holds_enough() {
        let dir = kroma_testing::temp_dir("random-sources");
        let short = dir.path().join("short");
        let long = dir.path().join("long");
        std::fs::write(&short, b"ab").unwrap();
        std::fs::write(&long, b"abcdefgh").unwrap();

        let read = read_first([dir.path().join("absent").as_path(), &short, &long], 4);
        let none = read_first([short.as_path()], 4);

        assert_eq!(read, Some(b"abcd".to_vec()));
        assert_eq!(none, None);
    }

    #[test]
    fn hashes_text_to_its_sha256_hex_and_shortens_it_to_sixteen_characters() {
        let digest = sha256_hex("abc");

        assert_eq!(
            digest,
            "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
        );
        assert_eq!(short_hash("abc"), "ba7816bf8f01cfea");
    }

    #[test]
    fn random_bytes_come_in_the_length_asked_and_differ_each_time() {
        let tokens: Vec<String> = (0..4).map(|_| random_token()).collect();
        let numbers: std::collections::HashSet<u32> = (0..8).map(|_| random_u32()).collect();

        assert_eq!(random_bytes(0).len(), 0);
        assert_eq!(random_bytes(17).len(), 17);
        assert!(
            tokens
                .iter()
                .all(|token| token.len() == 64 && hex::decode(token).is_ok())
        );
        assert_ne!(tokens[0], tokens[1]);
        assert!(numbers.len() > 1);
    }

    #[test]
    fn hashes_a_file_to_its_sha256_hex() {
        let dir = kroma_testing::temp_dir("sha256-abc");
        let file = dir.path().join("payload");
        std::fs::write(&file, b"abc").unwrap();

        let digest = sha256_file(&file).unwrap();

        assert_eq!(
            digest,
            "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
        );
    }

    #[test]
    fn hashes_a_file_larger_than_one_read_like_the_same_bytes_in_memory() {
        let bytes = vec![7u8; 1 << 20];
        let dir = kroma_testing::temp_dir("sha256-large");
        let file = dir.path().join("payload");
        std::fs::write(&file, &bytes).unwrap();

        let digest = sha256_file(&file).unwrap();

        assert_eq!(digest, hex::encode(Sha256::digest(&bytes)));
    }

    #[test]
    fn reports_a_missing_file_as_an_error() {
        let dir = kroma_testing::temp_dir("sha256-missing");

        let result = sha256_file(&dir.path().join("absent"));

        assert!(result.is_err());
    }

    #[test]
    fn a_device_id_must_be_long_enough_and_plain_enough() {
        assert!(valid_device_id("tv-abcdef"));
        assert!(valid_device_id(&"y".repeat(64)));
        assert!(!valid_device_id("short"));
        assert!(!valid_device_id(&"y".repeat(65)));
        assert!(!valid_device_id("has spaces"));
        assert!(!valid_device_id("../escape"));
        assert!(!valid_device_id(""));
    }

    #[test]
    fn a_label_loses_its_control_characters_and_its_overflow() {
        assert_eq!(clean_label("  Salon  ", 48), "Salon");
        assert_eq!(clean_label("Salon\nAdmin", 48), "SalonAdmin");
        assert_eq!(clean_label(&"a".repeat(80), 10), "a".repeat(10));
        assert_eq!(clean_label("téléviseur", 4), "télé");
    }
}
