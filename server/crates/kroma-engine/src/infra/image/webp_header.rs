//! The width a WebP file states in its own header, and whether it has
//! transparency (RFC 9649 §2.5 to §2.7), read without starting a process.

use std::io::Read;
use std::path::Path;

const HEADER: usize = 30;
const VP8_START_CODE: [u8; 3] = [0x9d, 0x01, 0x2a];
const VP8L_SIGNATURE: u8 = 0x2f;
const FOURTEEN_BITS: u32 = 0x3fff;
const VP8L_ALPHA: u32 = 1 << 28;
const VP8X_ALPHA: u8 = 0x10;

pub(super) fn width_of(path: &Path) -> Option<u32> {
    width(&header_of(path)?)
}

/// Whether the file at `path` says it has transparency. False for one that is
/// no WebP.
pub(super) fn is_see_through(path: &Path) -> bool {
    header_of(path).is_some_and(|header| see_through(&header))
}

fn header_of(path: &Path) -> Option<[u8; HEADER]> {
    let mut header = [0u8; HEADER];
    std::fs::File::open(path)
        .ok()?
        .read_exact(&mut header)
        .ok()?;
    Some(header)
}

/// The width `file`, a whole WebP, states.
pub(super) fn width_in(file: &[u8]) -> Option<u32> {
    width(file.first_chunk()?)
}

fn width(header: &[u8; HEADER]) -> Option<u32> {
    let payload = &header[20..];
    match (&header[..4], &header[8..16]) {
        (b"RIFF", b"WEBPVP8 ") => lossy(payload),
        (b"RIFF", b"WEBPVP8L") => lossless(payload),
        (b"RIFF", b"WEBPVP8X") => extended(payload),
        _ => None,
    }
}

fn see_through(header: &[u8; HEADER]) -> bool {
    let payload = &header[20..];
    match (&header[..4], &header[8..16]) {
        (b"RIFF", b"WEBPVP8L") => lossless_bits(payload) & VP8L_ALPHA != 0,
        (b"RIFF", b"WEBPVP8X") => payload[0] & VP8X_ALPHA != 0,
        _ => false,
    }
}

fn lossy(payload: &[u8]) -> Option<u32> {
    (payload[3..6] == VP8_START_CODE)
        .then(|| u32::from(u16::from_le_bytes([payload[6], payload[7]])) & FOURTEEN_BITS)
}

fn lossless(payload: &[u8]) -> Option<u32> {
    (payload[0] == VP8L_SIGNATURE).then(|| (lossless_bits(payload) & FOURTEEN_BITS) + 1)
}

fn lossless_bits(payload: &[u8]) -> u32 {
    u32::from_le_bytes([payload[1], payload[2], payload[3], payload[4]])
}

fn extended(payload: &[u8]) -> Option<u32> {
    Some(u32::from_le_bytes([payload[4], payload[5], payload[6], 0]) + 1)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn header(hex: &str) -> [u8; HEADER] {
        let bytes: Vec<u8> = (0..hex.len())
            .step_by(2)
            .map(|i| u8::from_str_radix(&hex[i..i + 2], 16).unwrap())
            .collect();
        bytes.try_into().unwrap()
    }

    #[test]
    fn a_lossy_file_states_its_width_after_the_start_code() {
        let poster = header("52494646fa0200005745425056503820ee0200005054009d012af401ee02");

        assert_eq!(width(&poster), Some(500));
    }

    #[test]
    fn a_lossy_width_keeps_fourteen_bits_and_drops_the_scale() {
        let widest = header("52494646080200005745425056503820fc010000503a009d012aff3f0200");

        assert_eq!(width(&widest), Some(16383));
    }

    #[test]
    fn a_lossless_file_states_its_width_less_one() {
        let logo = header("5249464626000000574542505650384c1a0000002f400104000750815408");

        assert_eq!(width(&logo), Some(321));
    }

    #[test]
    fn an_extended_file_states_its_canvas_width_less_one() {
        let backdrop = header("52494646f006000057454250565038580a00000010000000ff0400cf0200");

        assert_eq!(width(&backdrop), Some(1280));
    }

    #[test]
    fn a_file_that_is_not_webp_has_no_width_here() {
        let mut png = [0u8; HEADER];
        png[..8].copy_from_slice(b"\x89PNG\r\n\x1a\n");

        assert_eq!(width(&png), None);
    }

    #[test]
    fn a_webp_chunk_in_another_container_has_no_width() {
        let poster = "52494646fa0200005745425056503820ee0200005054009d012af401ee02";
        let riff_of_waves = header(&poster.replacen("57454250", "57415645", 1));
        let not_riff = header(&poster.replacen("52494646", "52494658", 1));

        assert_eq!(width(&riff_of_waves), None);
        assert_eq!(width(&not_riff), None);
    }

    #[test]
    fn a_lossy_chunk_without_its_start_code_has_no_width() {
        let broken = header("52494646fa0200005745425056503820ee020000505400000000f401ee02");

        assert_eq!(width(&broken), None);
    }

    #[test]
    fn a_file_shorter_than_the_header_has_no_width() {
        let dir = kroma_testing::temp_dir("webp-header");
        let path = dir.path().join("short.webp");
        std::fs::write(&path, b"RIFF\x00\x00\x00\x00WEBP").unwrap();

        assert_eq!(width_of(&path), None);
        assert!(!is_see_through(&path));
    }

    #[test]
    fn only_a_file_that_says_so_has_transparency() {
        let cases = [
            (
                "52494646fa0200005745425056503820ee0200005054009d012af401ee02",
                false,
            ),
            (
                "5249464626000000574542505650384c1a0000002f400104000750815408",
                false,
            ),
            (
                "5249464626000000574542505650384c1a0000002f400104100750815408",
                true,
            ),
            (
                "52494646f006000057454250565038580a00000000000000ff0400cf0200",
                false,
            ),
            (
                "52494646f006000057454250565038580a00000010000000ff0400cf0200",
                true,
            ),
        ];

        for (hex, expected) in cases {
            assert_eq!(see_through(&header(hex)), expected, "{hex}");
        }
    }
}
