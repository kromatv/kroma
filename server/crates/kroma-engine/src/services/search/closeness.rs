//! How closely the words somebody typed spell a name.

use std::collections::BTreeSet;
use std::str::Chars;

const EXACT: u32 = 3;
const PREFIX: u32 = 2;
const TYPO: u32 = 1;
const SPELLED_EXACTLY: usize = 4;

/// The letters of a word as a set. Comparing two sets rules out most of the
/// words that are not the one sought, without reading either.
#[derive(Clone, Copy, Default)]
struct Letters(u64);

impl Letters {
    fn of(word: &str) -> Self {
        Self(word.chars().fold(0, |held, letter| held | 1 << (u32::from(letter) % u64::BITS)))
    }

    fn missing_from(self, other: Self) -> usize {
        (self.0 & !other.0).count_ones() as usize
    }

    fn apart(self, other: Self) -> usize {
        (self.0 ^ other.0).count_ones() as usize
    }
}

struct Word {
    text: String,
    letters: Letters,
}

impl Word {
    fn of(text: String) -> Self {
        let letters = Letters::of(&text);
        Self { text, letters }
    }
}

/// The words of a name, folded as the index folds a query.
pub(super) struct Name {
    letters: Letters,
    words: Vec<Word>,
}

impl Name {
    pub(super) fn of(words: Vec<String>) -> Self {
        let words: Vec<Word> = words.into_iter().map(Word::of).collect();
        let letters = words.iter().fold(0, |held, word| held | word.letters.0);
        Self { letters: Letters(letters), words }
    }
}

struct SoughtWord {
    word: Word,
    typos: usize,
    unfinished: bool,
}

/// The words of a query, the last of which may be unfinished.
pub(super) struct Sought(Vec<SoughtWord>);

impl Sought {
    pub(super) fn of(query: &[String]) -> Self {
        let last = query.len().saturating_sub(1);
        let words = query.iter().enumerate().map(|(at, word)| SoughtWord {
            typos: usize::from(typos_in(word, SPELLED_EXACTLY)),
            word: Word::of(word.clone()),
            unfinished: at == last,
        });
        Self(words.collect())
    }

    /// How closely `name` covers every word sought, each by a word of its own.
    /// `None` when it leaves one out.
    pub(super) fn closeness(&self, name: &Name) -> Option<u32> {
        let spellable = |sought: &SoughtWord| {
            sought.word.letters.missing_from(name.letters) <= sought.typos
        };
        if !self.0.iter().all(spellable) {
            return None;
        }
        let mut taken: BTreeSet<usize> = BTreeSet::new();
        let mut total = 0;
        for sought in &self.0 {
            let (slot, score) = name
                .words
                .iter()
                .enumerate()
                .filter(|(slot, _)| !taken.contains(slot))
                .filter_map(|(slot, part)| Some((slot, sought.matched_by(part)?)))
                .max_by_key(|(_, score)| *score)?;
            taken.insert(slot);
            total += score;
        }
        Some(total)
    }
}

impl SoughtWord {
    fn matched_by(&self, part: &Word) -> Option<u32> {
        let word = &self.word;
        if self.unfinished && part.text.starts_with(&word.text) {
            return Some(if part.text == word.text { EXACT } else { PREFIX });
        }
        // An edit takes one letter out and puts one in, at most.
        if part.letters.apart(word.letters) > 2 * self.typos {
            return None;
        }
        if part.text == word.text {
            return Some(EXACT);
        }
        within(&part.text, &word.text, self.typos).then_some(TYPO)
    }
}

pub(super) fn typos_in(word: &str, spelled_exactly: usize) -> u8 {
    match word.chars().count() {
        letters if letters <= spelled_exactly => 0,
        0..=8 => 1,
        _ => 2,
    }
}

/// Whether `a` and `b` are at most `budget` single-character edits apart.
fn within(a: &str, b: &str, budget: usize) -> bool {
    edits_apart(a.chars(), b.chars(), budget)
}

fn edits_apart(a: Chars, b: Chars, budget: usize) -> bool {
    let (mut next_a, mut next_b) = (a, b);
    loop {
        let (a, b) = (next_a.clone(), next_b.clone());
        match (next_a.next(), next_b.next()) {
            (None, None) => return true,
            (x, y) if x == y => {}
            _ if budget == 0 => return false,
            _ => {
                return edits_apart(next_a.clone(), next_b.clone(), budget - 1)
                    || edits_apart(next_a, b, budget - 1)
                    || edits_apart(a, next_b, budget - 1)
            }
        }
    }
}

#[cfg(test)]
mod tests;
