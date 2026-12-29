const TAGS: &str = "biu";
const HARD_SPACE: char = '\u{a0}';

/// The lines of one subtitle while they are written.
#[derive(Default)]
pub(super) struct Line {
    written: String,
    open: Vec<char>,
    says_something: bool,
}

impl Line {
    pub(super) fn character(&mut self, character: char) {
        self.says_something |= !character.is_whitespace();
        self.written.push(character);
    }

    /// Follows the order that begins `left`, a hard space or the end of a line, and
    /// gives what comes after it.
    pub(super) fn escape<'a>(&mut self, left: &'a str) -> Option<&'a str> {
        let after = left.strip_prefix('\\')?;
        match after.chars().next()? {
            'N' | 'n' => self.end(),
            'h' => self.character(HARD_SPACE),
            _ => return None,
        }
        Some(&after[1..])
    }

    /// Ends a line. WebVTT holds no empty one: it would end the subtitle there.
    pub(super) fn end(&mut self) {
        self.trim();
        if !self.is_at_a_start() {
            self.written.push('\n');
        }
    }

    pub(super) fn is_at_a_start(&self) -> bool {
        self.written.is_empty() || self.written.ends_with('\n')
    }

    pub(super) fn ends_with(&self, character: char) -> bool {
        self.written.ends_with(character)
    }

    fn trim(&mut self) {
        let kept = self.written.trim_end_matches([' ', '\t']).len();
        self.written.truncate(kept);
    }

    /// Opens or closes bold, italic or underlined text, by its letter.
    pub(super) fn style(&mut self, tag: char, is_open: bool) {
        if !TAGS.contains(tag) || self.open.contains(&tag) == is_open {
            return;
        }
        if is_open {
            self.open.push(tag);
            self.written.extend(['<', tag, '>']);
            return;
        }
        let from = self.open.iter().position(|open| *open == tag).unwrap_or(0);
        let inside = self.open.split_off(from);
        inside
            .iter()
            .rev()
            .for_each(|tag| self.written.extend(['<', '/', *tag, '>']));
        inside
            .into_iter()
            .filter(|open| *open != tag)
            .for_each(|tag| self.style(tag, true));
    }

    pub(super) fn plain(&mut self) {
        let open = std::mem::take(&mut self.open);
        open.iter()
            .rev()
            .for_each(|tag| self.written.extend(['<', '/', *tag, '>']));
    }

    pub(super) fn into_text(mut self) -> String {
        let kept = self.written.trim_end().len();
        self.written.truncate(kept);
        self.plain();
        if self.says_something {
            self.written
        } else {
            String::new()
        }
    }
}

#[cfg(test)]
mod tests;
