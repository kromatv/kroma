use std::path::{Path, PathBuf};

const FILE: &str = "shrunk-speed";

/// How the last film made smaller went, for the next one to say what it will be.
#[derive(Clone, Copy, Debug, PartialEq)]
pub(super) struct Noted {
    /// How many seconds of film were made a second.
    pub(super) speed: f64,
    /// How much of its bytes was left of it, from 0 to 1.
    pub(super) share: f64,
}

impl Noted {
    /// What a small NAS does, for the first film of all.
    pub(super) const FIRST: Self = Self {
        speed: 25.0,
        share: 0.5,
    };

    pub(super) fn read(root: &Path) -> Option<Self> {
        let written = std::fs::read_to_string(file(root)).ok()?;
        let (speed, share) = written.split_once(' ')?;
        let noted = Self {
            speed: speed.parse().ok()?,
            share: share.parse().ok()?,
        };
        (noted.speed > 0.0 && noted.share > 0.0).then_some(noted)
    }

    pub(super) fn write(&self, root: &Path) {
        let _ = std::fs::write(file(root), format!("{} {}", self.speed, self.share));
    }
}

fn file(root: &Path) -> PathBuf {
    root.join(FILE)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn what_was_noted_is_read_again_and_nothing_else_is() {
        let dir = kroma_testing::temp_dir("offline-shrunk-noted");
        let noted = Noted { speed: 31.5, share: 0.42 };

        let before = Noted::read(dir.path());
        noted.write(dir.path());
        let after = Noted::read(dir.path());
        std::fs::write(file(dir.path()), "0 nothing").unwrap();

        assert_eq!([before, after, Noted::read(dir.path())], [None, Some(noted), None]);
    }
}
