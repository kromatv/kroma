#[derive(Debug)]
pub(super) enum Chunk<'a> {
    Text(&'a str),
    Action(&'a str),
}

pub(super) fn lex(input: &str) -> Vec<Chunk<'_>> {
    let mut chunks = Vec::new();
    let mut rest = input;
    while let Some(open) = rest.find("{{") {
        let (text, action) = rest.split_at(open);
        chunks.push(Chunk::Text(if action.starts_with("{{-") {
            text.trim_end()
        } else {
            text
        }));
        let Some((body, after)) = action[2..].split_once("}}") else {
            rest = action;
            break;
        };
        let body = body.strip_prefix('-').unwrap_or(body);
        let (body, after) = match body.strip_suffix('-') {
            Some(body) => (body, after.trim_ascii_start()),
            None => (body, after),
        };
        chunks.push(Chunk::Action(body.trim()));
        rest = after;
    }
    chunks.push(Chunk::Text(rest));
    chunks
}

#[cfg(test)]
mod tests {
    use super::super::render;
    use super::super::test_support::{ctx, unchanged};

    #[test]
    fn whitespace_trim_markers() {
        assert_eq!(render("a {{- \"b\" }}", &ctx()), "ab");
        assert_eq!(render("{{ \"a\" -}} b", &ctx()), "ab");
    }

    #[test]
    fn a_multibyte_template_is_not_split_mid_character() {
        // Definitions carry accented and CJK literals. The lexer advances by
        // UTF-8 length on purpose: slicing mid-character would panic.
        let c = ctx();
        assert_eq!(render("&q=Téléchargé", &c), "&q=Téléchargé");
        assert_eq!(render("&q=ダウンロード", &c), "&q=ダウンロード");
        // ...including around an action.
        assert_eq!(render("é{{ .Keywords }}é", &c), "éthe matrix 1999é");
        // ...and inside a broken one, where the fallback returns the source.
        unchanged("é{{ if .Config.freeleech }}é");
    }

    #[test]
    fn a_template_with_no_actions_at_all_is_passed_straight_through() {
        let c = ctx();
        assert_eq!(render("", &c), "");
        assert_eq!(render("/browse.php?x=1", &c), "/browse.php?x=1");
        // A lone brace is text, not the start of an action.
        assert_eq!(render("a{b}c", &c), "a{b}c");
    }

    #[test]
    fn a_four_byte_character_is_not_split_mid_character() {
        let c = ctx();
        assert_eq!(render("&q=𠜎", &c), "&q=𠜎");
        assert_eq!(render("𠜎{{ .Keywords }}𠜎", &c), "𠜎the matrix 1999𠜎");
    }
}
