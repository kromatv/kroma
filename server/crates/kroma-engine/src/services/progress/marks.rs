//! What the watched rule reads about each item, remembered for a few minutes.

use std::collections::HashMap;
use std::sync::Mutex;
use std::time::{Duration, Instant};

use super::lock;
use crate::db::ItemMarks;

const FRESH_FOR: Duration = Duration::from_secs(5 * 60);

#[derive(Default)]
pub(super) struct MarksCache {
    entries: Mutex<HashMap<String, (Instant, ItemMarks)>>,
}

impl MarksCache {
    pub(super) fn get(&self, item_id: &str, now: Instant) -> Option<ItemMarks> {
        let entries = lock(&self.entries);
        let (at, marks) = entries.get(item_id)?;
        fresh(*at, now).then_some(*marks)
    }

    pub(super) fn put(&self, item_id: &str, marks: ItemMarks, now: Instant) {
        let mut entries = lock(&self.entries);
        entries.retain(|_, (at, _)| fresh(*at, now));
        entries.insert(item_id.to_owned(), (now, marks));
    }
}

fn fresh(at: Instant, now: Instant) -> bool {
    now.saturating_duration_since(at) < FRESH_FOR
}

#[cfg(test)]
mod tests {
    use super::*;

    const MARKS: ItemMarks = ItemMarks {
        runtime_ms: Some(100_000),
        credits_ms: Some(90_000),
    };

    #[test]
    fn remembered_marks_are_served_while_they_are_fresh() {
        let cache = MarksCache::default();
        let start = Instant::now();
        cache.put("m1", MARKS, start);

        let soon = cache.get("m1", start + Duration::from_secs(60));

        assert_eq!(soon, Some(MARKS));
    }

    #[test]
    fn remembered_marks_are_read_again_once_a_few_minutes_old() {
        let cache = MarksCache::default();
        let start = Instant::now();
        cache.put("m1", MARKS, start);

        let later = cache.get("m1", start + FRESH_FOR);

        assert_eq!(later, None);
    }

    #[test]
    fn remembering_an_item_forgets_the_stale_ones() {
        let cache = MarksCache::default();
        let start = Instant::now();
        cache.put("m1", MARKS, start);

        cache.put("m2", MARKS, start + FRESH_FOR);

        assert_eq!(lock(&cache.entries).len(), 1);
    }
}
