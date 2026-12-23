//! Folding a title to its comparable form, and how close two of them are.

use crate::slug::{base_letter, is_combining_mark};

// Sorensen-Dice coefficient over the character bigrams of two folded titles, in
// `0.0..=1.0`. Chosen over edit distance because it is length- and
// word-order-tolerant: a missing subtitle degrades gracefully instead of falling
// off a cliff, and a transposed word costs far less than it would in Levenshtein.
pub(super) fn dice(a: &str, b: &str) -> f32 {
    if a.is_empty() {
        return 0.0;
    }
    if a == b {
        return 1.0;
    }
    let (mut left, right) = (bigrams(a), bigrams(b));
    let total = left.len() + right.len();
    // Consume each match so a repeated bigram cannot be counted twice.
    let mut hits = 0usize;
    for bg in right {
        if let Some(pos) = left.iter().position(|x| *x == bg) {
            left.swap_remove(pos);
            hits += 1;
        }
    }
    (2.0 * hits as f32) / total.max(1) as f32
}

/// Fold a title to its comparable form: lowercase, accents stripped, every run of
/// punctuation reduced to one space, leading article dropped.
pub fn normalize(raw: &str) -> String {
    strip_article(&normalize_core(raw))
}

/// [`normalize`], with every letter and digit outside Latin kept, lowercased,
/// where `normalize` drops it. Two names that differ only there stay two
/// names.
pub fn normalize_all_scripts(raw: &str) -> String {
    strip_article(&normalize_every_letter(raw))
}

/// Whether `raw` holds a letter or a digit outside Latin, which [`normalize`]
/// drops.
pub fn beyond_latin(raw: &str) -> bool {
    normalize_every_letter(raw) != normalize_core(raw)
}

// [`normalize_all_scripts`] without dropping a leading article.
pub(super) fn normalize_every_letter(raw: &str) -> String {
    folded(raw, char::is_alphanumeric)
}

// [`normalize`] without dropping a leading article. Used where the article is
// signal rather than noise: telling a literal title match ("Scary Movie") apart
// from one that only holds once the article is stripped ("A Scary Movie").
pub(super) fn normalize_core(raw: &str) -> String {
    folded(raw, |_| false)
}

fn folded(raw: &str, kept_beyond_latin: impl Fn(char) -> bool) -> String {
    let mut out = String::with_capacity(raw.len());
    for ch in raw.chars().flat_map(char::to_lowercase) {
        // A decomposed (NFD) accent, as macOS writes file names: the base letter
        // is already there, and a separator here would split the word.
        if is_combining_mark(ch) {
            continue;
        }
        match plain(ch, &kept_beyond_latin, &mut <[u8; 4]>::default()) {
            Some(letters) => out.push_str(letters),
            // A separator rather than nothing, so "spider-man" and "spider man"
            // agree.
            None if !out.ends_with(' ') => out.push(' '),
            None => {}
        }
    }
    out.trim().to_string()
}

fn plain(
    ch: char,
    kept_beyond_latin: impl Fn(char) -> bool,
    written: &mut [u8; 4],
) -> Option<&str> {
    if let Some(letters) = spelled(&LIGATURES, ch) {
        return Some(letters);
    }
    if let Some(letter) = base_letter(ch) {
        return Some(letter.encode_utf8(written));
    }
    kept_beyond_latin(ch).then(|| spelled(&ACCENTED, ch).unwrap_or(ch.encode_utf8(written)))
}

// The letters no decomposition reads as a plain one.
const LIGATURES: [(&str, &str); 8] = [
    ("æ", "ae"),
    ("œ", "oe"),
    ("ß", "ss"),
    ("þ", "th"),
    ("ø", "o"),
    ("ł", "l"),
    ("đð", "d"),
    ("ı", "i"),
];

// The accents of Cyrillic and Greek, which a file name often leaves out.
const ACCENTED: [(&str, &str); 11] = [
    ("ё", "е"),
    ("й", "и"),
    ("ї", "і"),
    ("ά", "α"),
    ("έ", "ε"),
    ("ή", "η"),
    ("ίϊΐ", "ι"),
    ("ό", "ο"),
    ("ύϋΰ", "υ"),
    ("ώ", "ω"),
    ("ς", "σ"),
];

fn spelled(letters: &[(&str, &'static str)], ch: char) -> Option<&'static str> {
    let &(_, plain) = letters.iter().find(|(written, _)| written.contains(ch))?;
    Some(plain)
}

/// Strip decomposed (NFD) combining marks, leaving precomposed accents intact.
/// The lightest touch that makes an NFD title (macOS filenames) searchable: it
/// turns `e` + U+0301 into `e` without otherwise altering case, punctuation or a
/// precomposed `é`. Use it for a provider query where [`normalize`]'s fuller
/// folding (lowercasing, article stripping) would be too lossy.
pub fn strip_combining(s: &str) -> String {
    s.chars().filter(|&c| !is_combining_mark(c)).collect()
}

// Articles a catalog title may or may not carry ("The Matrix" vs "Matrix", "Le
// Fabuleux destin..." vs "Fabuleux destin..."). Both sides are normalized first,
// so `l'` is already `l `.
const ARTICLES: [&str; 12] = [
    "the ", "a ", "an ", "le ", "la ", "les ", "l ", "un ", "une ", "der ", "die ", "das ",
];

pub(super) fn strip_article(s: &str) -> String {
    ARTICLES
        .iter()
        .find_map(|art| s.strip_prefix(art))
        .unwrap_or(s)
        .to_string()
}

fn bigrams(s: &str) -> Vec<(char, char)> {
    let chars: Vec<char> = s.chars().collect();
    chars.windows(2).map(|w| (w[0], w[1])).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_latin_accent_and_ligature_folds_to_ascii() {
        assert_eq!(
            normalize("Ångström Ça Ñandú Øst Ünter Ýes"),
            "angstrom ca nandu ost unter yes"
        );
        assert_eq!(normalize("Àáâãä Òóôõöø Ùúûü ÿÝ"), "aaaaa oooooo uuuu yy");
        assert_eq!(normalize("Æon Flux"), "aeon flux");
        assert_eq!(normalize("Œuvre"), "oeuvre");
        assert_eq!(normalize("Straße"), "strasse");
        assert_eq!(normalize("Pokłosie"), "poklosie");
        assert_eq!(normalize("Đorđe Þór"), "dorde thor");
        assert_eq!(normalize("Kış Işığı"), "kis isigi");
        assert_eq!(normalize("Příběh žluťáska"), "pribeh zlutaska");
    }

    #[test]
    fn cyrillic_and_greek_fold_to_their_letters_without_accents() {
        assert_eq!(normalize_all_scripts("Ёлки"), "елки");
        assert_eq!(
            normalize_all_scripts("Стаи\u{0306}"),
            normalize_all_scripts("Стай")
        );
        assert_eq!(
            normalize_all_scripts("Πολίτικη Κουζίνα"),
            "πολιτικη κουζινα"
        );
        assert_eq!(
            normalize_all_scripts("ΠΟΛΙΤΗΣ"),
            normalize_all_scripts("Πολίτης")
        );
    }

    #[test]
    fn normalize_folds_case_accents_and_punctuation() {
        assert_eq!(normalize("Amélie"), "amelie");
        assert_eq!(
            normalize("Spider-Man: No Way Home"),
            "spider man no way home"
        );
        assert_eq!(normalize("  WALL·E  "), "wall e");
        assert_eq!(normalize("Fast & Furious"), "fast furious");
    }

    #[test]
    fn a_name_keeps_the_letters_outside_latin_that_normalize_drops() {
        assert_eq!(normalize("Dark 疾風伝"), "dark");
        assert_eq!(normalize_all_scripts("Dark 疾風伝"), "dark 疾風伝");
        assert_eq!(normalize_all_scripts("БРАТ 2"), "брат 2");
        assert_eq!(normalize_all_scripts("七人の侍"), "七人の侍");
    }

    #[test]
    fn a_name_is_beyond_latin_when_one_of_its_letters_is() {
        assert!(beyond_latin("Dark 疾風伝"));
        assert!(beyond_latin("Брат 2"));
        assert!(!beyond_latin("Pokłosie: Část 2"));
        assert!(!beyond_latin("Ame\u{0301}lie"));
        assert!(!beyond_latin("  ·—  "));
    }

    #[test]
    fn a_name_in_latin_folds_the_same_with_every_letter_kept() {
        assert_eq!(normalize_all_scripts("The Matrix"), "matrix");
        assert_eq!(normalize_all_scripts("Ame\u{0301}lie"), "amelie");
        assert_eq!(
            normalize_all_scripts("Spider-Man: No Way Home"),
            "spider man no way home"
        );
        assert_eq!(normalize_all_scripts("  ·—  "), "");
    }

    #[test]
    fn normalize_drops_a_leading_article() {
        assert_eq!(normalize("The Matrix"), "matrix");
        assert_eq!(normalize("L'Auberge espagnole"), "auberge espagnole");
        // Only a *leading* article, and only as a whole word.
        assert_eq!(normalize("Theodore"), "theodore");
    }

    #[test]
    fn normalize_drops_decomposed_combining_marks() {
        // macOS filenames are NFD: "é" arrives as `e` + U+0301. The mark must be
        // dropped, not folded to a word-splitting space ("de tective").
        assert_eq!(normalize("de\u{0301}tective"), "detective");
        assert_eq!(normalize("Ame\u{0301}lie"), "amelie");
        // Decomposed and precomposed forms fold identically.
        assert_eq!(normalize("Ame\u{0301}lie"), normalize("Amélie"));
    }

    #[test]
    fn strip_combining_removes_marks_but_keeps_precomposed() {
        // NFD "Amélie" (e + U+0301) loses the mark; a precomposed é is untouched.
        assert_eq!(strip_combining("Ame\u{0301}lie"), "Amelie");
        assert_eq!(strip_combining("Amélie"), "Amélie");
        assert_eq!(strip_combining("Ace Ventura"), "Ace Ventura");
    }

    fn similarity(a: &str, b: &str) -> f32 {
        dice(&normalize(a), &normalize(b))
    }

    #[test]
    fn similarity_is_one_for_equivalent_titles_and_zero_for_empty() {
        assert_eq!(similarity("The Matrix", "Matrix"), 1.0);
        assert_eq!(similarity("Amélie", "amelie"), 1.0);
        assert_eq!(similarity("", "Matrix"), 0.0);
        // A single-char title has no bigrams; nothing to compare against.
        assert_eq!(similarity("A", "Matrix"), 0.0);
        assert_eq!(similarity("M", "Z"), 0.0);
        assert_eq!(similarity("", ""), 0.0);
    }

    #[test]
    fn similarity_degrades_gracefully_on_a_missing_subtitle() {
        let s = similarity("Blade Runner", "Blade Runner 2049");
        assert!(s > 0.8, "expected a high partial score, got {s}");
        assert!(s < 1.0);
    }

    #[test]
    fn similarity_is_low_for_unrelated_titles() {
        assert!(similarity("The Matrix", "Frozen") < 0.3);
    }
}
