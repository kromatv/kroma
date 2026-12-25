const HIDDEN: &str = "[hidden]";

const KEY_PARAMETERS: [&str; 11] = [
    "access_token",
    "api_key",
    "apikey",
    "auth_key",
    "authkey",
    "key",
    "passkey",
    "password",
    "rsskey",
    "token",
    "torrent_pass",
];

pub(crate) fn without_keys(text: &str) -> String {
    let mut pieces = text.split('=');
    let mut shown = pieces.next().unwrap_or_default().to_string();
    for piece in pieces {
        let (value, rest) = piece.split_at(piece.find(ends_a_value).unwrap_or(piece.len()));
        let hides = !value.is_empty() && ends_with_a_key_name(&shown);
        shown.push('=');
        shown.push_str(if hides { HIDDEN } else { value });
        shown.push_str(rest);
    }
    shown
}

fn ends_with_a_key_name(text: &str) -> bool {
    let name = text
        .rsplit(|c: char| !c.is_ascii_alphanumeric() && c != '_')
        .next()
        .unwrap_or_default()
        .to_ascii_lowercase();
    KEY_PARAMETERS.contains(&name.as_str())
}

fn ends_a_value(c: char) -> bool {
    c.is_whitespace() || "&;,\"'<>()[]{}".contains(c)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn hides_the_key_of_a_quoted_address_and_keeps_the_rest() {
        let quoted = r#"Request to https://tracker.example/api?t=search&amp;apikey=k3yk3y&amp;q=dune failed"#;

        let shown = without_keys(quoted);

        assert_eq!(
            shown,
            "Request to https://tracker.example/api?t=search&amp;apikey=[hidden]&amp;q=dune failed"
        );
    }

    #[test]
    fn hides_every_key_whatever_its_case_and_where_it_ends() {
        let shown = without_keys("?ApiKey=one&passkey=two torrent_pass=three");

        assert_eq!(
            shown,
            "?ApiKey=[hidden]&passkey=[hidden] torrent_pass=[hidden]"
        );
    }

    #[test]
    fn leaves_a_parameter_that_only_ends_like_a_key() {
        let text = "monkey=banana&turkey=roast&page=2";

        assert_eq!(without_keys(text), text);
    }

    #[test]
    fn leaves_an_empty_key_and_an_attribute_named_key() {
        let text = r#"?apikey=&t=caps <field key="size">"#;

        assert_eq!(without_keys(text), text);
    }

    #[test]
    fn leaves_a_text_without_an_address() {
        assert_eq!(
            without_keys("Incorrect user credentials"),
            "Incorrect user credentials"
        );
    }
}
