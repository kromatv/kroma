use super::line::Line;

const LONGEST_TAG: usize = 256;
const KNOWN: [&str; 6] = ["b", "i", "u", "s", "br", "font"];

pub(super) fn said(text: &str) -> String {
    let mut line = Line::default();
    let mut left = text;
    while let Some(next) = left.chars().next() {
        left = line
            .escape(left)
            .unwrap_or_else(|| read(left, next, &mut line));
    }
    line.into_text()
}

// Follows or writes what `left` begins with, and gives what comes after it.
fn read<'a>(left: &'a str, next: char, line: &mut Line) -> &'a str {
    match next {
        '<' => return tag(left, line),
        '{' => return braces(left, line),
        '\n' => line.end(),
        '\r' => {}
        ' ' if line.is_at_a_start() => {}
        _ => line.character(next),
    }
    &left[next.len_utf8()..]
}

// A tag is not shown, whether it means anything here or not. What only looks like
// one is, as in `<<A title>>`.
fn tag<'a>(left: &'a str, line: &mut Line) -> &'a str {
    let end = left[1..].find(['<', '>']).map(|end| end + 1);
    let end = end.filter(|end| left[*end..].starts_with('>') && *end < LONGEST_TAG);
    let is_quoted = line.ends_with('<');
    let Some(end) = end.filter(|end| is_a_tag(&left[1..*end], is_quoted)) else {
        line.character('<');
        return &left[1..];
    };
    let inside = &left[1..end];
    let (is_open, name) = inside
        .strip_prefix('/')
        .map_or((true, inside), |name| (false, name));
    let name = name
        .split([' ', '/'])
        .next()
        .unwrap_or_default()
        .to_ascii_lowercase();
    match name.as_str() {
        "b" | "i" | "u" => name.chars().for_each(|name| line.style(name, is_open)),
        "br" => line.end(),
        _ => {}
    }
    &left[end + 1..]
}

fn is_a_tag(inside: &str, is_quoted: bool) -> bool {
    let name = inside.strip_prefix('/').unwrap_or(inside);
    let name = name.split(' ').next().unwrap_or_default();
    if is_quoted && !KNOWN.iter().any(|known| name.eq_ignore_ascii_case(known)) {
        return false;
    }
    let is_worded = name
        .chars()
        .all(|character| character.is_ascii_alphanumeric() || "_/".contains(character));
    is_worded && name.starts_with(|first: char| first.is_ascii_alphabetic())
}

// Files made from other formats keep their orders to the player: `{\an8}` or
// `{y:i}`.
fn braces<'a>(left: &'a str, line: &mut Line) -> &'a str {
    let inside = left[1..].split_once('}').map(|(inside, _)| inside);
    let is_an_order = |inside: &&str| {
        let mut letters = inside.chars();
        let first = letters.next().unwrap_or(' ');
        first == '\\' || "CcFfoPSsYy".contains(first) && letters.next() == Some(':')
    };
    match inside.filter(is_an_order) {
        Some(inside) => &left[inside.len() + 2..],
        None => {
            line.character('{');
            &left[1..]
        }
    }
}

#[cfg(test)]
mod tests;
