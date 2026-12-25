use crate::definition::TextEncoding;

pub(super) fn query_param(value: &str, key: &str, encoding: TextEncoding) -> String {
    let query = value.split_once('?').map(|(_, q)| q).unwrap_or(value);
    for pair in query.split('&') {
        if let Some((k, v)) = pair.split_once('=') {
            if k == key {
                return url_decode(v, encoding);
            }
        }
    }
    String::new()
}

pub(super) fn url_decode(s: &str, encoding: TextEncoding) -> String {
    let mut out = Vec::with_capacity(s.len());
    let mut rest = s.as_bytes();
    while let [first, after @ ..] = rest {
        let plain = if *first == b'+' { b' ' } else { *first };
        let (byte, left) = escaped_byte(rest).unwrap_or((plain, after));
        out.push(byte);
        rest = left;
    }
    encoding.decode(&out)
}

fn escaped_byte(text: &[u8]) -> Option<(u8, &[u8])> {
    let [b'%', high, low, after @ ..] = text else {
        return None;
    };
    let digit = |hex: u8| char::from(hex).to_digit(16);
    let byte = digit(*high)? * 16 + digit(*low)?;
    Some((byte as u8, after))
}

/// Percent-encode (RFC 3986 unreserved) the bytes `s` has in `encoding`.
/// `pub(crate)` so the session layer's form/query encoding shares one
/// implementation.
pub(crate) fn url_encode(s: &str, encoding: TextEncoding) -> String {
    let mut out = String::new();
    for &b in encoding.encode(s).as_ref() {
        match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
                out.push(b as char)
            }
            _ => out.push_str(&format!("%{b:02X}")),
        }
    }
    out
}

const NAMED_ENTITIES: &[(&str, char)] = &[
    ("amp", '&'),
    ("lt", '<'),
    ("gt", '>'),
    ("quot", '"'),
    ("apos", '\''),
    ("nbsp", '\u{00a0}'),
];

const LONGEST_ENTITY: usize = 10;

pub(super) fn html_decode(s: &str) -> String {
    let mut out = String::new();
    let mut rest = s;
    while let Some(at) = rest.find('&') {
        let (text, entity) = rest.split_at(at);
        let (decoded, after) = decode_entity(entity).unwrap_or(('&', &entity[1..]));
        out.push_str(text);
        out.push(decoded);
        rest = after;
    }
    out.push_str(rest);
    out
}

fn decode_entity(entity: &str) -> Option<(char, &str)> {
    let end = entity.find(';').filter(|&at| at <= LONGEST_ENTITY)?;
    let decoded = entity_char(&entity[1..end])?;
    Some((decoded, &entity[end + 1..]))
}

fn entity_char(name: &str) -> Option<char> {
    let Some(number) = name.strip_prefix('#') else {
        let (_, named) = NAMED_ENTITIES.iter().find(|(known, _)| *known == name)?;
        return Some(*named);
    };
    let code = match number.strip_prefix(['x', 'X']) {
        Some(hex) => u32::from_str_radix(hex, 16),
        None => number.parse(),
    };
    char::from_u32(code.ok()?)
}

pub(super) fn html_encode(s: &str) -> String {
    s.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
}

#[cfg(test)]
mod tests {
    use crate::context::Context;
    use crate::definition::TextEncoding;
    use crate::filters::apply;
    use crate::filters::tests::{f, run};

    #[test]
    fn url_and_html() {
        assert_eq!(run("a%20b%2Fc", &[f("urldecode", &[])]), "a b/c");
        assert_eq!(run("a b/c", &[f("urlencode", &[])]), "a%20b%2Fc");
        assert_eq!(
            run("Tom &amp; Jerry &#39;s", &[f("htmldecode", &[])]),
            "Tom & Jerry 's"
        );
    }

    #[test]
    fn links_are_read_and_written_in_the_encoding_of_the_tracker() {
        let latin = Context {
            encoding: TextEncoding::named("iso-8859-1"),
            ..Default::default()
        };

        assert_eq!(apply("Am%E9lie", &[f("urldecode", &[])], &latin), "Amélie");
        assert_eq!(apply("Amélie", &[f("urlencode", &[])], &latin), "Am%E9lie");
        assert_eq!(
            apply("dl?name=Am%E9lie", &[f("querystring", &["name"])], &latin),
            "Amélie"
        );
    }

    #[test]
    fn querystring_filter() {
        assert_eq!(
            run("https://x/dl?id=99&k=v", &[f("querystring", &["id"])]),
            "99"
        );
    }

    #[test]
    fn querystring_returns_empty_when_the_key_is_absent() {
        assert_eq!(
            run("https://x/dl?id=99&k=v", &[f("querystring", &["missing"])]),
            ""
        );
        assert_eq!(run("https://x/dl", &[f("querystring", &["id"])]), "");
    }

    #[test]
    fn html_encode_escapes_entities() {
        assert_eq!(
            run("1 < 2 & 3", &[f("htmlencode", &[])]),
            "1 &lt; 2 &amp; 3"
        );
        assert_eq!(
            run("say \"hi\"", &[f("htmlencode", &[])]),
            "say &quot;hi&quot;"
        );
    }

    #[test]
    fn html_decode_hex_and_unknown_entities() {
        // Hex numeric entity decodes.
        assert_eq!(run("&#x41;&#x42;", &[f("htmldecode", &[])]), "AB");
        // An unknown entity is left verbatim (never dropped).
        assert_eq!(run("&foo;bar", &[f("htmldecode", &[])]), "&foo;bar");
        // A bare ampersand with no terminating `;` stays literal.
        assert_eq!(run("Tom & Jerry", &[f("htmldecode", &[])]), "Tom & Jerry");
    }

    #[test]
    fn url_decode_plus_and_malformed_escapes() {
        // `+` decodes to a space.
        assert_eq!(run("a+b+c", &[f("urldecode", &[])]), "a b c");
        // A malformed `%zz` escape is passed through byte-for-byte.
        assert_eq!(run("a%zzb", &[f("urldecode", &[])]), "a%zzb");
    }

    #[test]
    fn querystring_no_match_and_no_question_mark() {
        // A missing key yields empty.
        assert_eq!(
            run("https://x/dl?id=99", &[f("querystring", &["missing"])]),
            ""
        );
        // A bare `k=v&...` (no `?`) is treated as the query itself.
        assert_eq!(run("id=5&k=v", &[f("querystring", &["k"])]), "v");
    }

    #[test]
    fn an_entity_of_ten_characters_is_decoded_and_a_longer_one_is_left_as_written() {
        assert_eq!(run("&#00000065;", &[f("htmldecode", &[])]), "A");
        assert_eq!(run("&#000000065;", &[f("htmldecode", &[])]), "&#000000065;");
    }

    #[test]
    fn an_escape_cut_short_by_the_end_of_the_text_is_left_as_written() {
        assert_eq!(run("a%2", &[f("urldecode", &[])]), "a%2");
        assert_eq!(run("a%2F", &[f("urldecode", &[])]), "a/");
    }
}
