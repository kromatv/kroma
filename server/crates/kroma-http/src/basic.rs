const ALPHABET: &[u8] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

pub(crate) fn encode(input: &[u8]) -> String {
    input.chunks(3).flat_map(four_chars).collect()
}

fn four_chars(bytes: &[u8]) -> [char; 4] {
    let byte = |at: usize| bytes.get(at).copied().unwrap_or_default();
    let bits = u32::from_be_bytes([byte(0), byte(1), byte(2), 0]);
    [0, 1, 2, 3].map(|at| {
        if at > bytes.len() {
            return '=';
        }
        ALPHABET[(bits << (6 * at) >> 26) as usize].into()
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn base64_matches_reference() {
        assert_eq!(encode(b""), "");
        assert_eq!(encode(b"a"), "YQ==");
        assert_eq!(encode(b"ab"), "YWI=");
        assert_eq!(encode(b"abc"), "YWJj");
        assert_eq!(encode(b"user:pass"), "dXNlcjpwYXNz");
    }

    #[test]
    fn base64_extra_vectors_and_padding() {
        assert_eq!(encode(b"Man"), "TWFu");
        assert_eq!(encode(b"hello world"), "aGVsbG8gd29ybGQ=");
        assert_eq!(
            encode(b"any carnal pleasure."),
            "YW55IGNhcm5hbCBwbGVhc3VyZS4="
        );
        assert_eq!(encode(&[0xFF, 0xFF, 0xFF]), "////");
        assert_eq!(encode(&[0x00]), "AA==");
    }
}
