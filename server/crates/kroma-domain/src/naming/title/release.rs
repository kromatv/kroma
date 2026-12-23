//! The release junk that trails a name: where it starts, word by word.

// "Hard" release tokens (lowercase): unambiguous scene/source/codec markers.
// Nobody titles a film `BluRay` or `x265`, so the first one reliably ends the
// real title.
const HARD_TOKENS: &[&str] = &[
    "4k",
    "uhd",
    "bluray",
    "blu",
    "brrip",
    "bdrip",
    "bdremux",
    "webrip",
    "webdl",
    "hdtv",
    "sdtv",
    "pdtv",
    "dvdrip",
    "dvdscr",
    "dvd",
    "remux",
    "hdrip",
    "x264",
    "x265",
    "h264",
    "h265",
    "hevc",
    "avc",
    "xvid",
    "divx",
    "av1",
    "mpeg2",
    "vc1",
    "aac",
    "ac3",
    "eac3",
    "dts",
    "truehd",
    "atmos",
    "ddp",
    "dd5",
    "flac",
    "opus",
    "hdr",
    "hdr10",
    "hdr10plus",
    "dv",
    "dovi",
    "sdr",
    "10bit",
    "8bit",
    "vostfr",
];

// "Soft" tokens: real dictionary words that also appear as release tags
// (`FRENCH` dub, `EXTENDED`/`UNCUT` cut, `IMAX`…). They end the title **only**
// when they sit directly inside the trailing release run (adjacent to a hard
// marker), so legitimate titles like "The French Dispatch" and "Uncut Gems"
// survive intact.
const SOFT_TOKENS: &[&str] = &[
    "french",
    "truefrench",
    "subfrench",
    "vff",
    "vof",
    "vfq",
    "multi",
    "extended",
    "unrated",
    "uncut",
    "imax",
    "proper",
    "repack",
    "remastered",
    "remaster",
    "theatrical",
    "integrale",
];

// Byte index where the trailing release run begins, or `None`.
//
// A hard marker (`1080p`, `BluRay`, `x265`, …) opens the run; soft dictionary
// words (`FRENCH`, `EXTENDED`, `UNCUT`, …) are absorbed only when they sit
// directly before it. So "Movie FRENCH 1080p" drops both words, while "The
// French Dispatch" and "Uncut Gems" (no adjacent hard marker) keep theirs.
pub(super) fn release_cut_index(s: &str) -> Option<usize> {
    let words: Vec<&str> = s.split(' ').collect();
    let hard = words.iter().position(|word| is_hard_word(word))?;
    let soft = words[..hard]
        .iter()
        .rev()
        .take_while(|word| is_soft_word(word))
        .count();
    Some(words[..hard - soft].iter().map(|word| word.len() + 1).sum())
}

// Strip surrounding punctuation and keep the part before a `-` (so `BluRay-1080p`
// and `AAC-trailer` reduce to their leading token), lowercased.
fn token_head(word: &str) -> String {
    let w = word
        .trim_matches(|c: char| !c.is_ascii_alphanumeric())
        .to_ascii_lowercase();
    w.split('-').next().unwrap_or(&w).to_string()
}

// A resolution token like `720p` / `1080p` / `2160p` / `1080i`.
fn is_resolution(head: &str) -> bool {
    head.strip_suffix(['p', 'i'])
        .is_some_and(|rest| !rest.is_empty() && rest.bytes().all(|b| b.is_ascii_digit()))
}

fn is_hard_word(word: &str) -> bool {
    let head = token_head(word);
    HARD_TOKENS.contains(&head.as_str()) || is_resolution(&head)
}

fn is_soft_word(word: &str) -> bool {
    SOFT_TOKENS.contains(&token_head(word).as_str())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn cut(name: &str) -> &str {
        &name[..release_cut_index(name).unwrap_or(name.len())]
    }

    #[test]
    fn a_name_is_cut_at_its_first_release_word() {
        for (name, kept) in [
            ("The Matrix 1080p BluRay x264-GRP", "The Matrix "),
            ("Movie BluRay-1080p", "Movie "),
            ("Movie 720i", "Movie "),
            ("Movie  x265", "Movie  "),
            ("1080p BluRay", ""),
            ("Just A Clean Title", "Just A Clean Title"),
            ("P is for p", "P is for p"),
            ("Se7en 1080", "Se7en 1080"),
        ] {
            assert_eq!(cut(name), kept, "{name}");
        }
    }

    #[test]
    fn the_words_of_a_dictionary_go_only_right_before_a_release_word() {
        for (name, kept) in [
            ("Movie FRENCH 1080p", "Movie "),
            ("Movie EXTENDED UNCUT x264", "Movie "),
            ("FRENCH 1080p", ""),
            ("The French Dispatch 1080p", "The French Dispatch "),
            ("Uncut Gems", "Uncut Gems"),
        ] {
            assert_eq!(cut(name), kept, "{name}");
        }
    }
}
