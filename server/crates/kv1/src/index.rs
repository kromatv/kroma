use std::path::Path;

use crate::bytes::read_u64;
use crate::film::Unread;
use crate::source::Source;
use crate::track::Key;

const LAYOUT: u8 = 1;
const KEY: usize = 16;

/// Where a film can be begun, found by going through one whose file does not say.
/// [`Film::open_by`](crate::Film::open_by) opens the film with it.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct Index {
    keys: Vec<Key>,
    lasting: i64,
}

impl Index {
    pub(crate) fn new(mut keys: Vec<Key>, lasting: i64) -> Self {
        keys.sort_unstable_by_key(|key| key.time);
        keys.dedup_by_key(|key| key.time);
        Self { keys, lasting }
    }

    /// Goes through the film at `path`. It reads a few bytes of each second where
    /// the file tells how long its parts are, and all of it otherwise. `None` once
    /// `goes_on` says no.
    pub fn of(path: &Path, mut goes_on: impl FnMut() -> bool) -> Result<Option<Self>, Unread> {
        let (source, _) = Source::at(path)?;
        source.survey(&mut goes_on)
    }

    /// What [`Self::read`] makes the same index of.
    pub fn kept(&self) -> Vec<u8> {
        let mut kept = vec![LAYOUT];
        kept.extend(self.lasting.to_be_bytes());
        for key in &self.keys {
            kept.extend(key.time.to_be_bytes());
            kept.extend(key.place.to_be_bytes());
        }
        kept
    }

    /// `None` where `kept` is not what [`Self::kept`] gave.
    pub fn read(kept: &[u8]) -> Option<Self> {
        let (layout, told) = kept.split_first()?;
        let (lasting, keys) = told.split_at_checked(size_of::<i64>())?;
        let (keys, []) = keys.as_chunks::<KEY>() else {
            return None;
        };
        if *layout != LAYOUT {
            return None;
        }
        let key = |key: &[u8; KEY]| {
            Some(Key {
                time: read_u64(key, 0)?.cast_signed(),
                place: read_u64(key, 8)?,
            })
        };
        Some(Self {
            lasting: read_u64(lasting, 0)?.cast_signed(),
            keys: keys.iter().filter_map(key).collect(),
        })
    }

    pub(crate) fn keys(&self) -> &[Key] {
        &self.keys
    }

    pub(crate) fn lasting(&self) -> i64 {
        self.lasting
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn index() -> Index {
        let key = |time, place| Key { time, place };
        Index::new(vec![key(2000, 700), key(0, 90), key(2000, 800)], 4040)
    }

    #[test]
    fn an_index_is_read_as_it_was_kept() {
        let read = Index::read(&index().kept()).expect("one of ours");

        assert_eq!(read, index());
        assert_eq!((read.keys().len(), read.lasting()), (2, 4040));
    }

    #[test]
    fn an_index_of_another_layout_or_cut_short_is_not_read() {
        let kept = index().kept();
        let another = [&[LAYOUT + 1], &kept[1..]].concat();

        assert_eq!(Index::read(&another), None);
        assert_eq!(Index::read(&kept[..kept.len() - 1]), None);
        assert_eq!(Index::read(&kept[..5]), None);
        assert_eq!(Index::read(b""), None);
    }
}
