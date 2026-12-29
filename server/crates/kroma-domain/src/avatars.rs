//! The Kromies an account can wear as its picture, row by row, and the one a
//! new account starts with. The pictures themselves are `kroma-avatars`.

use std::collections::HashSet;

/// Where a drawn avatar is served, and how a stored `avatar_url` is told apart
/// from an uploaded photo.
pub const AVATAR_PREFIX: &str = "/api/avatars/";

/// Avatars that go together, under one title.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct AvatarRow {
    pub id: &'static str,
    pub avatars: &'static [&'static str],
}

/// Every avatar, in the order a picker shows them. An id is stored with the
/// accounts that wear it, so one is added or left out but never renamed.
pub const AVATAR_ROWS: [AvatarRow; 6] = [
    AvatarRow {
        id: "hello",
        avatars: &[
            "wave", "clap", "hurray", "hug", "love", "peekaboo", "kiss", "salute", "victory",
            "hop", "blush", "proud",
        ],
    },
    AvatarRow {
        id: "party",
        avatars: &[
            "dab",
            "disco",
            "singer",
            "rock",
            "twist",
            "groove",
            "charleston",
            "robot",
            "hula",
            "birthday",
            "conductor",
            "rally",
        ],
    },
    AvatarRow {
        id: "films",
        avatars: &[
            "popcorn",
            "thriller",
            "tearjerker",
            "award",
            "director",
            "zapper",
            "premiere",
            "hush",
            "camera",
            "applause",
            "comedy",
            "sofa",
        ],
    },
    AvatarRow {
        id: "feelings",
        avatars: &[
            "angry", "grumpy", "crying", "sad", "shy", "shocked", "dizzy", "puzzled", "facepalm",
            "scared", "bored", "pleading",
        ],
    },
    AvatarRow {
        id: "easy",
        avatars: &[
            "zen", "nap", "yawn", "cocoa", "melody", "beach", "sprout", "chilly", "thinker",
            "gelato", "gamer", "stroll",
        ],
    },
    AvatarRow {
        id: "fun",
        avatars: &[
            "hero",
            "kitty",
            "royal",
            "cheeky",
            "detective",
            "sneeze",
            "zombie",
            "aeroplane",
            "pizza",
            "chicken",
            "magic",
            "cool",
        ],
    },
];

/// Whether `id` names an avatar of [`AVATAR_ROWS`].
pub fn is_avatar(id: &str) -> bool {
    AVATAR_ROWS.iter().any(|row| row.avatars.contains(&id))
}

/// The address an account that wears `id` stores as its picture.
pub fn avatar_url(id: &str) -> String {
    format!("{AVATAR_PREFIX}{id}.webp")
}

/// The picture a new account starts with: one of the first row that nobody in
/// `worn` has yet, or any of that row once they are all taken. The same `seed`
/// always gets the same one.
pub fn first_avatar_url(seed: &str, worn: &HashSet<String>) -> String {
    let row = AVATAR_ROWS[0].avatars;
    let start = seed.bytes().fold(0, |sum, byte| sum + usize::from(byte));
    let turn = |step: usize| avatar_url(row[(start + step) % row.len()]);
    (0..row.len())
        .map(turn)
        .find(|url| !worn.contains(url))
        .unwrap_or_else(|| turn(0))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_row_fills_whole_lines_and_no_avatar_is_offered_twice() {
        let all: Vec<&str> = AVATAR_ROWS.iter().flat_map(|row| row.avatars).copied().collect();

        let unique: HashSet<&&str> = all.iter().collect();

        assert_eq!(unique.len(), all.len());
        assert!(AVATAR_ROWS.iter().all(|row| row.avatars.len() == 12));
    }

    #[test]
    fn an_avatar_is_known_by_its_exact_id() {
        assert!(is_avatar("popcorn"));
        assert!(!is_avatar("Popcorn"));
        assert!(!is_avatar("../popcorn"));
        assert!(!is_avatar(""));
    }

    #[test]
    fn a_new_account_starts_with_one_of_the_first_row() {
        let url = first_avatar_url("a", &HashSet::new());

        assert_eq!(url, "/api/avatars/clap.webp");
        assert_eq!(first_avatar_url("a", &HashSet::new()), url);
    }

    #[test]
    fn an_account_whose_avatar_is_worn_starts_with_the_one_after_it() {
        let worn = HashSet::from([avatar_url("clap")]);

        assert_eq!(first_avatar_url("a", &worn), avatar_url("hurray"));
    }

    #[test]
    fn a_household_of_twelve_never_shares_an_avatar() {
        let mut worn = HashSet::new();

        for _ in 0..12 {
            assert!(worn.insert(first_avatar_url("same seed", &worn)));
        }

        let shared = first_avatar_url("same seed", &worn);
        assert_eq!(shared, first_avatar_url("same seed", &HashSet::new()));
    }
}
