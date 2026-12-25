use std::mem;

/// The pieces of `text` between the `cuts` that no quote, bracket or
/// parenthesis holds, each with the cut it follows.
pub(super) fn split<'a>(text: &'a str, cuts: &[char]) -> Vec<(Option<char>, &'a str)> {
    let mut pieces = Vec::new();
    let mut start = 0;
    let mut cut = None;
    for (at, c) in outside(text).filter(|(_, c)| cuts.contains(c)) {
        pieces.push((cut.replace(c), &text[start..at]));
        start = at + c.len_utf8();
    }
    pieces.push((cut, &text[start..]));
    pieces
}

/// What comes before the first parenthesis of `text`, what it holds, and what
/// comes after it.
pub(super) fn split_group(text: &str) -> Option<(&str, &str, &str)> {
    let mut parentheses = outside(text).filter(|(_, c)| matches!(c, '(' | ')'));
    let (open, _) = parentheses.next()?;
    let (close, _) = parentheses.next()?;
    Some((&text[..open], &text[open + 1..close], &text[close + 1..]))
}

/// The text a CSS string or name stands for, on one line as an element's is.
pub(super) fn text_of(argument: &str) -> String {
    let argument = argument.trim();
    let mut rest = ['"', '\'']
        .iter()
        .find_map(|quote| argument.strip_prefix(*quote)?.strip_suffix(*quote))
        .unwrap_or(argument);
    let mut text = String::new();
    while let Some((before, escape)) = rest.split_once('\\') {
        text.push_str(before);
        let (escaped, after) = read_escape(escape);
        text.extend(escaped);
        rest = after;
    }
    text.push_str(rest);
    text.replace(char::is_whitespace, " ")
}

// A CSS escape is a character's code in hexadecimal, or the character itself.
fn read_escape(escape: &str) -> (Option<char>, &str) {
    let digits = escape
        .chars()
        .take(6)
        .take_while(char::is_ascii_hexdigit)
        .count();
    if digits == 0 {
        let mut chars = escape.chars();
        return (chars.next(), chars.as_str());
    }
    let (code, after) = escape.split_at(digits);
    let escaped = u32::from_str_radix(code, 16).ok().and_then(char::from_u32);
    (escaped, after.strip_prefix(' ').unwrap_or(after))
}

// The characters no quote, bracket or parenthesis holds, the brackets and
// parentheses that open and close there included.
fn outside(text: &str) -> impl Iterator<Item = (usize, char)> + '_ {
    let mut reader = Reader::default();
    text.char_indices()
        .filter(move |(_, c)| reader.is_outside(*c))
}

#[derive(Default)]
struct Reader {
    escaped: bool,
    quote: Option<char>,
    depth: usize,
}

impl Reader {
    fn is_outside(&mut self, c: char) -> bool {
        if mem::take(&mut self.escaped) {
            return false;
        }
        if c == '\\' {
            self.escaped = true;
            return false;
        }
        if self.quote.is_some() {
            self.quote = self.quote.filter(|open| *open != c);
            return false;
        }
        self.is_unheld(c)
    }

    fn is_unheld(&mut self, c: char) -> bool {
        match c {
            '"' | '\'' => {
                self.quote = Some(c);
                false
            }
            '(' | '[' => {
                self.depth += 1;
                self.depth == 1
            }
            ')' | ']' => {
                self.depth = self.depth.saturating_sub(1);
                self.depth == 0
            }
            _ => self.depth == 0,
        }
    }
}
