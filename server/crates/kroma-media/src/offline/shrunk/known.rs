use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

use kroma_primitives::file_stamp;
use kv1::Whole;

use crate::indexes;
use crate::offline::lock;

/// Which films can be made smaller here, each looked into once.
#[derive(Default)]
pub(in crate::offline) struct Known(Mutex<HashMap<PathBuf, (String, bool)>>);

impl Known {
    /// Whether the film at `input` can be made smaller here.
    pub(super) fn knows(&self, input: &Path) -> bool {
        self.look_into(input).unwrap_or_default()
    }

    fn look_into(&self, input: &Path) -> Option<bool> {
        let stamp = file_stamp(input)?;
        let known = lock(&self.0).get(input).cloned();
        if let Some((_, answer)) = known.filter(|(read, _)| *read == stamp) {
            return Some(answer);
        }
        let film = indexes::open(input, &[]).ok()?;
        let whole = Whole::smaller(film, Vec::new());
        let answer = whole.is_some_and(|whole| whole.can_be_smaller().unwrap_or_default());
        lock(&self.0).insert(input.to_owned(), (stamp, answer));
        Some(answer)
    }
}
