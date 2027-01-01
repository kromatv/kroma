/// Numbers of any width put one after the other in a run of bytes.
#[derive(Default)]
pub(crate) struct Writer {
    bytes: Vec<u8>,
    held: u64,
    waiting: u32,
}

impl Writer {
    pub(crate) fn clear(&mut self) {
        self.bytes.clear();
        self.held = 0;
        self.waiting = 0;
    }

    /// The low `width` bits of `value`, at most 32.
    #[inline(always)]
    pub(crate) fn put(&mut self, value: u32, width: u32) {
        self.held = self.held << width | u64::from(value);
        self.waiting += width;
        if self.waiting >= 32 {
            self.waiting -= 32;
            self.bytes
                .extend(((self.held >> self.waiting) as u32).to_be_bytes());
        }
    }

    pub(crate) fn flag(&mut self, is_set: bool) {
        self.put(u32::from(is_set), 1);
    }

    /// Fills the last byte with zeros.
    pub(crate) fn close(&mut self) {
        self.put(0, (8 - self.waiting % 8) % 8);
        while self.waiting > 0 {
            self.waiting -= 8;
            self.bytes.push((self.held >> self.waiting) as u8);
        }
    }

    /// How many were put so far.
    pub(crate) fn bits(&self) -> usize {
        self.bytes.len() * 8 + self.waiting as usize
    }

    /// Adds zeros up to `size` bytes, once closed.
    pub(crate) fn lengthen(&mut self, size: usize) {
        self.bytes.resize(size, 0);
    }

    pub(crate) fn bytes(&self) -> &[u8] {
        &self.bytes
    }

    pub(crate) fn bytes_mut(&mut self) -> &mut [u8] {
        &mut self.bytes
    }
}
