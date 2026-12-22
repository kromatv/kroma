//! The few fields read out of a router's XML, by tag name, whatever prefix its
//! namespace carries.

const ENTITIES: [(&str, &str); 5] = [
    ("&lt;", "<"),
    ("&gt;", ">"),
    ("&quot;", "\""),
    ("&apos;", "'"),
    ("&amp;", "&"),
];

pub(crate) fn text_of(xml: &str, tag: &str) -> Option<String> {
    let start = open_end(xml, tag)?;
    let end = start + close_start(&xml[start..], tag)?;
    let raw = xml[start..end].trim();
    (!raw.is_empty()).then(|| unescape(raw))
}

pub(crate) fn blocks<'a>(xml: &'a str, tag: &str) -> Vec<&'a str> {
    let mut found = Vec::new();
    let mut rest = xml;
    while let Some(start) = open_end(rest, tag) {
        let Some(length) = close_start(&rest[start..], tag) else {
            break;
        };
        found.push(&rest[start..start + length]);
        rest = &rest[start + length..];
    }
    found
}

fn open_end(xml: &str, tag: &str) -> Option<usize> {
    let mut from = 0;
    while let Some(at) = xml[from..].find('<') {
        let name_at = from + at + 1;
        let close = name_at + xml[name_at..].find('>')?;
        if local_name(&xml[name_at..close]) == tag {
            return Some(close + 1);
        }
        from = close;
    }
    None
}

fn close_start(xml: &str, tag: &str) -> Option<usize> {
    let mut from = 0;
    while let Some(at) = xml[from..].find("</") {
        let name_at = from + at + 2;
        let close = name_at + xml[name_at..].find('>')?;
        if local_name(&xml[name_at..close]) == tag {
            return Some(from + at);
        }
        from = close;
    }
    None
}

fn local_name(inside: &str) -> &str {
    let name = inside.split_whitespace().next().unwrap_or_default();
    name.rsplit_once(':').map_or(name, |(_, local)| local)
}

fn unescape(text: &str) -> String {
    replace_all(text, ENTITIES.iter().copied())
}

pub(crate) fn escape(text: &str) -> String {
    replace_all(
        text,
        ENTITIES
            .iter()
            .rev()
            .map(|&(entity, plain)| (plain, entity)),
    )
}

fn replace_all<'a>(text: &str, pairs: impl Iterator<Item = (&'a str, &'a str)>) -> String {
    pairs.fold(text.to_string(), |text, (from, to)| text.replace(from, to))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_field_is_read_whatever_prefix_its_tag_carries() {
        let xml = "<s:Body><u:Answer xmlns:u=\"urn:x\"><NewExternalIPAddress> 203.0.113.7 </NewExternalIPAddress></u:Answer></s:Body>";

        assert_eq!(
            text_of(xml, "NewExternalIPAddress").as_deref(),
            Some("203.0.113.7")
        );
        assert!(text_of(xml, "Answer").is_some());
        assert_eq!(text_of(xml, "Missing"), None);
    }

    #[test]
    fn an_empty_or_unclosed_field_reads_as_nothing() {
        assert_eq!(text_of("<a></a>", "a"), None);
        assert_eq!(blocks("<a></a>", "a"), vec![""]);
        assert_eq!(text_of("<a>open", "a"), None);
    }

    #[test]
    fn a_tag_whose_name_only_starts_the_same_is_another_tag() {
        let xml = "<serviceList><service><serviceType>urn:a</serviceType></service></serviceList>";

        assert_eq!(
            blocks(xml, "service"),
            vec!["<serviceType>urn:a</serviceType>"]
        );
    }

    #[test]
    fn every_block_of_a_tag_is_listed_in_order() {
        let xml = "<r><b>one</b><c/><b>two</b><b>open";

        assert_eq!(blocks(xml, "b"), vec!["one", "two"]);
    }

    #[test]
    fn text_goes_in_and_comes_out_escaped() {
        assert_eq!(escape("KROMA <&>"), "KROMA &lt;&amp;&gt;");
        assert_eq!(
            text_of("<a>KROMA &lt;&amp;&gt;</a>", "a").as_deref(),
            Some("KROMA <&>")
        );
    }
}
