//! Whether one folder holds another, by their paths alone.

use std::path::{Component, Path, PathBuf};

/// Whether `outer` is `inner` or a folder above it. Both are compared part by
/// part once `.` and `..` are resolved, so `/media/Films` holds
/// `/media/Films/4K` and not `/media/Films 4K`. Links are not followed.
pub fn holds(outer: &str, inner: &str) -> bool {
    resolved(inner).starts_with(resolved(outer))
}

/// Whether one of two folders holds the other, so a file could be in both.
pub fn overlap(one: &str, other: &str) -> bool {
    holds(one, other) || holds(other, one)
}

fn resolved(folder: &str) -> PathBuf {
    let mut path = PathBuf::new();
    for part in Path::new(folder.trim()).components() {
        match part {
            Component::CurDir => {}
            Component::ParentDir => {
                path.pop();
            }
            other => path.push(other),
        }
    }
    path
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_folder_holds_itself_and_every_folder_below_it() {
        assert!(holds("/media/Films", "/media/Films"));
        assert!(holds("/media/Films", "/media/Films/4K"));
        assert!(!holds("/media/Films/4K", "/media/Films"));
    }

    #[test]
    fn a_folder_does_not_hold_a_sibling_whose_name_starts_the_same() {
        assert!(!holds("/media/Films", "/media/Films 4K"));
        assert!(!holds("/media/Films", "/media/Films4K/Heat"));
    }

    #[test]
    fn folders_are_compared_once_their_spelling_is_resolved() {
        assert!(holds("/media/Films/", "/media/Films/4K"));
        assert!(holds("/media/./Films", "/media/Films/4K"));
        assert!(holds("./Films", "Films/4K"));
        assert!(holds("/media/Series/../Films", "/media/Films/4K"));
        assert!(holds(" /media/Films ", "/media/Films/4K"));
    }

    #[test]
    fn two_folders_overlap_whichever_one_holds_the_other() {
        assert!(overlap("/media", "/media/Films"));
        assert!(overlap("/media/Films", "/media"));
        assert!(!overlap("/media/Films", "/media/Series"));
    }
}
