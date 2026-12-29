use super::line::Line;
use super::styles::Styles;

// Its number in the script, its layer, its style, who says it, three margins, an
// effect and the text.
const FIELDS: usize = 9;

struct Reading<'a> {
    line: Line,
    styles: &'a Styles,
    style: &'a str,
    is_drawing: bool,
}

pub(super) fn said(text: &str, styles: &Styles) -> String {
    let fields: Vec<&str> = text.splitn(FIELDS, ',').collect();
    let &[_, _, style, _, _, _, _, _, mut left] = &fields[..] else {
        return String::new();
    };
    let style = style.trim();
    let mut reading = Reading {
        line: Line::default(),
        styles,
        style,
        is_drawing: false,
    };
    reading.styled(style);
    while let Some(next) = left.chars().next() {
        left = reading.next(left, next);
    }
    reading.line.into_text()
}

impl Reading<'_> {
    fn next<'a>(&mut self, left: &'a str, next: char) -> &'a str {
        if let Some((orders, after)) = left.strip_prefix('{').and_then(|left| left.split_once('}'))
        {
            orders
                .split('\\')
                .skip(1)
                .for_each(|order| self.order(order.trim()));
            return after;
        }
        let after = &left[next.len_utf8()..];
        if self.is_drawing || "\r\n".contains(next) {
            return after;
        }
        self.line.escape(left).unwrap_or_else(|| {
            self.line.character(next);
            after
        })
    }

    fn styled(&mut self, name: &str) {
        self.line.plain();
        let styles = self.styles;
        styles
            .of(name)
            .iter()
            .for_each(|tag| self.line.style(*tag, true));
    }

    fn order(&mut self, order: &str) {
        let style = order.strip_prefix('r');
        match style.filter(|name| !name.starts_with("nd")) {
            Some("") => self.styled(self.style),
            Some(name) => self.styled(name),
            None => self.one(order),
        }
    }

    // An order of one letter and a number, or none.
    fn one(&mut self, order: &str) {
        let letter = order.chars().next().unwrap_or(' ');
        let value = order.get(letter.len_utf8()..).unwrap_or_default();
        match (letter, value.parse::<u32>()) {
            ('b' | 'i' | 'u', _) if value.is_empty() => self.as_its_style(letter),
            (_, Err(_)) => {}
            ('p', Ok(size)) => self.is_drawing = size > 0,
            // A weight, where it is neither a yes nor a no.
            ('b', Ok(weight)) => self.line.style('b', weight == 1 || weight >= 600),
            (_, Ok(value)) => self.line.style(letter, value > 0),
        }
    }

    fn as_its_style(&mut self, letter: char) {
        let is_so = self.styles.of(self.style).contains(&letter);
        self.line.style(letter, is_so);
    }
}

#[cfg(test)]
mod tests;
