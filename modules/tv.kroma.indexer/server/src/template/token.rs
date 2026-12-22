use super::Term;

pub(super) enum Token {
    Pipe,
    Open,
    Close,
    Term(Term),
}

pub(super) fn tokenize(s: &str) -> Vec<Token> {
    let mut tokens = Vec::new();
    let mut rest = s.trim_start();
    while let Some(first) = rest.chars().next() {
        let (token, after) = match first {
            '|' => (Token::Pipe, &rest[1..]),
            '(' => (Token::Open, &rest[1..]),
            ')' => (Token::Close, &rest[1..]),
            _ => term(first, rest),
        };
        tokens.push(token);
        rest = after.trim_start();
    }
    tokens
}

fn term(first: char, rest: &str) -> (Token, &str) {
    let (term, after) = match first {
        '"' => quoted(&rest[1..]),
        '`' => raw(&rest[1..]),
        '.' => field(rest),
        _ => word(rest),
    };
    (Token::Term(term), after)
}

fn quoted(text: &str) -> (Term, &str) {
    let mut literal = String::new();
    let mut chars = text.chars();
    while let Some(c) = chars.next() {
        match c {
            '"' => break,
            '\\' => literal.push(chars.next().map_or(c, unescaped)),
            _ => literal.push(c),
        }
    }
    (Term::Str(literal), chars.as_str())
}

fn unescaped(escape: char) -> char {
    match escape {
        'n' => '\n',
        't' => '\t',
        'r' => '\r',
        other => other,
    }
}

fn raw(text: &str) -> (Term, &str) {
    let (literal, after) = text.split_once('`').unwrap_or((text, ""));
    (Term::Str(literal.to_string()), after)
}

fn field(rest: &str) -> (Term, &str) {
    let (path, after) = split_where(rest, |c| !(c.is_alphanumeric() || matches!(c, '_' | '.')));
    let segments = path
        .split('.')
        .filter(|segment| !segment.is_empty())
        .map(String::from)
        .collect();
    (Term::Field(segments), after)
}

fn word(rest: &str) -> (Term, &str) {
    let (word, after) = split_where(rest, |c| c.is_whitespace() || matches!(c, '|' | '(' | ')'));
    (Term::Ident(word.to_string()), after)
}

fn split_where(text: &str, ends: fn(char) -> bool) -> (&str, &str) {
    text.split_at(text.find(ends).unwrap_or(text.len()))
}

#[cfg(test)]
mod tests {
    use super::super::render;
    use crate::context::Context;

    #[test]
    fn escape_sequences_inside_a_double_quoted_literal_are_decoded() {
        let d = Context::default();
        assert_eq!(render(r#"{{ replace "a b" " " "\n" }}"#, &d), "a\nb");
        assert_eq!(render(r#"{{ replace "a b" " " "\t" }}"#, &d), "a\tb");
        assert_eq!(render(r#"{{ replace "a b" " " "\r" }}"#, &d), "a\rb");
        assert_eq!(render(r#"{{ replace "a b" " " "\q" }}"#, &d), "aqb");
        assert_eq!(render("{{ `raw\\nliteral` }}", &d), "raw\\nliteral");
    }
}
