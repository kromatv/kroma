use std::borrow::Cow;

use encoding_rs::{Encoding, UTF_8};
use serde::Deserialize;

/// What a tracker writes its pages in, and reads its forms and links in. A
/// label no browser knows is read as UTF-8.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct TextEncoding(&'static Encoding);

impl TextEncoding {
    pub fn named(label: &str) -> Self {
        TextEncoding(Encoding::for_label(label.as_bytes()).unwrap_or(UTF_8))
    }

    /// A byte order mark wins over the encoding the definition declares.
    pub fn decode(self, bytes: &[u8]) -> String {
        self.0.decode(bytes).0.into_owned()
    }

    /// A character the encoding does not have becomes its HTML reference
    /// (`&#1076;`), as in a form a browser sends.
    pub fn encode(self, text: &str) -> Cow<'_, [u8]> {
        self.0.encode(text).0
    }
}

impl Default for TextEncoding {
    fn default() -> Self {
        TextEncoding(UTF_8)
    }
}

impl<'de> Deserialize<'de> for TextEncoding {
    fn deserialize<D: serde::Deserializer<'de>>(d: D) -> Result<Self, D::Error> {
        Ok(Self::named(&String::deserialize(d)?))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn text_goes_through_the_encoding_and_back() {
        for (label, text, bytes) in [
            ("windows-1251", "Дюна", b"\xc4\xfe\xed\xe0".as_slice()),
            ("ISO-8859-2", "Őrült", b"\xd5r\xfclt"),
            ("iso-8859-1", "Amélie", b"Am\xe9lie"),
            ("tis-620", "หนัง", b"\xcb\xb9\xd1\xa7"),
            ("UTF-8", "Дюна", "Дюна".as_bytes()),
        ] {
            let encoding = TextEncoding::named(label);

            assert_eq!(encoding.encode(text), bytes, "{label}");
            assert_eq!(encoding.decode(bytes), text, "{label}");
        }
    }

    #[test]
    fn an_unknown_label_is_read_as_utf8() {
        assert_eq!(TextEncoding::named("klingon"), TextEncoding::default());
    }

    #[test]
    fn a_byte_order_mark_wins_and_is_dropped() {
        let encoding = TextEncoding::named("windows-1251");

        let text = encoding.decode("\u{feff}Дюна".as_bytes());

        assert_eq!(text, "Дюна");
    }

    #[test]
    fn a_character_the_encoding_lacks_is_sent_as_its_html_reference() {
        let encoding = TextEncoding::named("iso-8859-1");

        let bytes = encoding.encode("é д");

        assert_eq!(bytes.as_ref(), b"\xe9 &#1076;");
    }
}
