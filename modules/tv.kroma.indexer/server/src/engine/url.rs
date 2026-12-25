/// Join a base URL with a rendered path, percent-encoding URL-illegal
/// characters a definition template can emit (space, `"`, `<`, `>`, backtick,
/// `{}`, `|`, `\`, `^`, controls) while leaving structural characters and
/// existing `%`-escapes untouched, so self-escaping definitions are not
/// double-encoded. Absolute URLs are sanitized too, one that starts with `//`
/// takes the scheme of the base, and `magnet:` URIs pass through.
pub fn join_url(base: &str, path: &str) -> String {
    let p = path.trim();
    if p.starts_with("magnet:") {
        return p.to_string();
    }
    if p.starts_with("http://") || p.starts_with("https://") {
        return sanitize_url_path(p);
    }
    if let (Some(host), Some((scheme, _))) = (p.strip_prefix("//"), base.split_once("://")) {
        return format!("{scheme}://{}", sanitize_url_path(host));
    }
    let base = base.trim_end_matches('/');
    let p = sanitize_url_path(p.trim_start_matches('/'));
    format!("{base}/{p}")
}

fn sanitize_url_path(path: &str) -> String {
    let mut out = String::with_capacity(path.len());
    for c in path.chars() {
        if is_illegal_in_a_url(c) {
            out.push_str(&format!("%{:02X}", c as u32));
        } else {
            out.push(c);
        }
    }
    out
}

fn is_illegal_in_a_url(c: char) -> bool {
    c.is_ascii_control() || " \"<>`{}|\\^".contains(c)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn url_joining() {
        assert_eq!(
            join_url("https://x.to/", "/browse?q=a"),
            "https://x.to/browse?q=a"
        );
        assert_eq!(join_url("https://x.to", "dl/1"), "https://x.to/dl/1");
        assert_eq!(join_url("https://x.to/", "https://cdn/z"), "https://cdn/z");
        assert_eq!(join_url("https://x.to/", "magnet:?xt=1"), "magnet:?xt=1");
    }

    #[test]
    fn a_link_that_names_its_host_alone_takes_the_scheme_of_the_base() {
        assert_eq!(
            join_url("https://x.to/", "//d.x.to/download/1 2"),
            "https://d.x.to/download/1%202"
        );
        assert_eq!(join_url("http://x.to", "//cdn/z"), "http://cdn/z");
    }

    #[test]
    fn url_joining_encodes_spaces_in_path_segments_and_query() {
        assert_eq!(
            join_url("https://x.to", "/sort-search/The Matrix 1999/time"),
            "https://x.to/sort-search/The%20Matrix%201999/time"
        );
        assert_eq!(
            join_url("https://x.to", "/search?q=The Matrix 1999"),
            "https://x.to/search?q=The%20Matrix%201999"
        );
    }

    #[test]
    fn url_joining_encodes_spaces_in_absolute_urls() {
        assert_eq!(
            join_url(
                "https://x.to",
                "https://api.example/q.php?q=toy story 5&cat=200,201"
            ),
            "https://api.example/q.php?q=toy%20story%205&cat=200,201"
        );
    }

    #[test]
    fn url_joining_leaves_existing_percent_escapes_and_structure_untouched() {
        assert_eq!(
            join_url("https://x.to", "/search?q=The%20Matrix"),
            "https://x.to/search?q=The%20Matrix"
        );
        assert_eq!(
            join_url("https://x.to", "/s?a=1&b=2#frag"),
            "https://x.to/s?a=1&b=2#frag"
        );
        assert_eq!(
            join_url("https://x.to", "/p/100%25-off"),
            "https://x.to/p/100%25-off"
        );
    }

    #[test]
    fn url_joining_encodes_other_illegal_characters() {
        assert_eq!(
            join_url("https://x.to", "/q?a\"b<c>d`e{f}|g\\h^i"),
            "https://x.to/q?a%22b%3Cc%3Ed%60e%7Bf%7D%7Cg%5Ch%5Ei"
        );
    }

    #[test]
    fn url_joining_encodes_control_characters() {
        assert_eq!(
            join_url("https://x.to", "/q?a=\u{1}b\tc\u{7f}é"),
            "https://x.to/q?a=%01b%09c%7Fé"
        );
    }
}
