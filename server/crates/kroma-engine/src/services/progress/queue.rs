//! The saves waiting to be written, and the ones a drain is writing.

use std::collections::HashMap;

use crate::db::PositionSave;

pub(super) type Key = (String, String);

pub(super) fn key(user_id: &str, item_id: &str) -> Key {
    (user_id.to_owned(), item_id.to_owned())
}

#[derive(Default)]
pub(super) struct Queue {
    waiting: HashMap<Key, PositionSave>,
    writing: HashMap<Key, PositionSave>,
}

impl Queue {
    pub(super) fn wait(&mut self, save: PositionSave) {
        self.waiting.insert(key(&save.user_id, &save.item_id), save);
    }

    pub(super) fn latest(&self, key: &Key) -> Option<&PositionSave> {
        self.waiting.get(key).or_else(|| self.writing.get(key))
    }

    pub(super) fn take_all(&mut self) -> Vec<PositionSave> {
        self.writing = std::mem::take(&mut self.waiting);
        self.writing.values().cloned().collect()
    }

    pub(super) fn written(&mut self) {
        self.writing.clear();
    }

    pub(super) fn refused(&mut self) {
        for (key, save) in self.writing.drain() {
            self.waiting.entry(key).or_insert(save);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn at(position_ms: i64) -> PositionSave {
        PositionSave {
            user_id: "u1".into(),
            item_id: "m1".into(),
            position_ms,
            duration_ms: None,
            updated_at: format!("2021-01-01T00:00:{:02}Z", position_ms / 1_000),
            finished: false,
        }
    }

    #[test]
    fn a_later_save_of_the_same_item_replaces_the_one_waiting() {
        let mut queue = Queue::default();
        queue.wait(at(1_000));
        queue.wait(at(2_000));

        let taken = queue.take_all();

        assert_eq!(taken, [at(2_000)]);
    }

    #[test]
    fn a_save_being_written_is_still_the_latest_until_it_is_written() {
        let mut queue = Queue::default();
        queue.wait(at(1_000));
        queue.take_all();
        let while_writing = queue.latest(&key("u1", "m1")).cloned();

        queue.written();

        assert_eq!(while_writing, Some(at(1_000)));
        assert_eq!(queue.latest(&key("u1", "m1")), None);
    }

    #[test]
    fn a_refused_save_goes_back_behind_a_newer_one_that_arrived_meanwhile() {
        let mut queue = Queue::default();
        queue.wait(at(1_000));
        queue.take_all();
        queue.wait(at(2_000));

        queue.refused();

        assert_eq!(queue.take_all(), [at(2_000)]);
    }
}
