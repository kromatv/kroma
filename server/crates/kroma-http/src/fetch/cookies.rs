/// Adds `line` to the one `Cookie` header a request may carry (RFC 6265 §5.4).
pub(super) fn add_cookies(headers: &mut Vec<(String, String)>, line: String) {
    let given = headers
        .iter_mut()
        .find(|(name, _)| name.eq_ignore_ascii_case("cookie"));
    match given {
        Some((_, sent)) => *sent = format!("{sent}; {line}"),
        None => headers.push(("cookie".to_string(), line)),
    }
}

#[cfg(test)]
mod tests {
    use super::add_cookies;

    fn headers(given: &[(&str, &str)]) -> Vec<(String, String)> {
        given
            .iter()
            .map(|(name, value)| (name.to_string(), value.to_string()))
            .collect()
    }

    #[test]
    fn the_cookies_of_the_jar_join_the_ones_the_caller_gave() {
        let mut sent = headers(&[("Accept", "*/*"), ("Cookie", "view=full")]);

        add_cookies(&mut sent, "sid=1".to_string());

        assert_eq!(sent, headers(&[("Accept", "*/*"), ("Cookie", "view=full; sid=1")]));
    }

    #[test]
    fn the_cookies_of_the_jar_go_alone_when_the_caller_gave_none() {
        let mut sent = headers(&[("Accept", "*/*")]);

        add_cookies(&mut sent, "sid=1".to_string());

        assert_eq!(sent, headers(&[("Accept", "*/*"), ("cookie", "sid=1")]));
    }
}
