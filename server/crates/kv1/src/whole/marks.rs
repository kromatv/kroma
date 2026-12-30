/// What is known of one part of the file once it was made.
#[derive(Clone, Debug, PartialEq, Eq)]
pub(super) struct Mark {
    pub(super) len: u32,
    /// How many bytes come between the part before and what this one begins with.
    pub(super) before: u32,
    /// When each sound begins in it, or `None` for one that has nothing there.
    pub(super) heard: Vec<Option<u64>>,
}

/// The marks of all the parts, of which those after the first unknown one count
/// for nothing yet.
pub(super) struct Marks {
    parts: Vec<Option<Mark>>,
    sounds: usize,
    known: usize,
    len: u64,
}

impl Marks {
    pub(super) fn new(parts: usize, sounds: usize) -> Self {
        Self {
            parts: vec![None; parts],
            sounds,
            known: 0,
            len: 0,
        }
    }

    pub(super) fn note(&mut self, index: usize, mark: Mark) {
        if let Some(place) = self.parts.get_mut(index) {
            *place = Some(mark);
        }
        while let Some(Some(next)) = self.parts.get(self.known) {
            self.len += u64::from(next.before + next.len);
            self.known += 1;
        }
    }

    /// `len` bytes more come before the part at `index`, which is known.
    pub(super) fn put_before(&mut self, index: usize, len: u32) {
        if let Some(Some(mark)) = self.parts.get_mut(index) {
            mark.before = len;
        }
        if index < self.known {
            self.len += u64::from(len);
        }
    }

    /// How many parts are known, from the first on.
    pub(super) fn known(&self) -> usize {
        self.known
    }

    /// How many bytes those come to.
    pub(super) fn len(&self) -> u64 {
        self.len
    }

    pub(super) fn each(&self) -> impl Iterator<Item = &Mark> {
        self.parts.iter().take(self.known).flatten()
    }

    /// The part that holds the byte `at` of them, and how many bytes come before
    /// that part. Past them all, the one after the last.
    pub(super) fn at(&self, at: u64) -> (usize, u64) {
        let mut before = 0;
        for (index, mark) in self.each().enumerate() {
            let end = before + u64::from(mark.before + mark.len);
            if at < end {
                return (index, before);
            }
            before = end;
        }
        (self.known, before)
    }

    pub(super) fn written(&self) -> Vec<u8> {
        let mut written = Vec::with_capacity(self.known * self.stride());
        for mark in self.each() {
            written.extend(mark.len.to_le_bytes());
            let heard = mark.heard.iter().map(|heard| heard.unwrap_or(u64::MAX));
            heard.for_each(|heard| written.extend(heard.to_le_bytes()));
        }
        written
    }

    pub(super) fn read(&mut self, written: &[u8]) {
        for (index, mark) in written
            .chunks_exact(self.stride())
            .enumerate()
            .skip(self.known)
        {
            let (len, heard) = mark
                .split_first_chunk()
                .map_or((0, mark), |(len, heard)| (u32::from_le_bytes(*len), heard));
            let (heard, _) = heard.as_chunks();
            let heard = heard.iter().map(|heard| u64::from_le_bytes(*heard));
            let heard = heard
                .map(|heard| (heard != u64::MAX).then_some(heard))
                .collect();
            self.note(
                index,
                Mark {
                    len,
                    before: 0,
                    heard,
                },
            );
        }
    }

    fn stride(&self) -> usize {
        size_of::<u32>() + self.sounds * size_of::<u64>()
    }
}

#[cfg(test)]
mod tests;
