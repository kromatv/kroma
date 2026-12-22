use anyhow::{anyhow, Result};

use super::boxes::Kind;

pub(crate) struct Reader<'a> {
    buf: &'a [u8],
    at: usize,
}

impl<'a> Reader<'a> {
    pub(crate) fn new(buf: &'a [u8]) -> Self {
        Self { buf, at: 0 }
    }

    pub(crate) fn take(&mut self, n: usize) -> Result<&'a [u8]> {
        let end = self
            .at
            .checked_add(n)
            .filter(|end| *end <= self.buf.len())
            .ok_or_else(|| anyhow!("a box ends before its fields do"))?;
        let out = &self.buf[self.at..end];
        self.at = end;
        Ok(out)
    }

    pub(crate) fn skip(&mut self, n: usize) -> Result<()> {
        self.take(n).map(|_| ())
    }

    pub(crate) fn u16(&mut self) -> Result<u16> {
        Ok(u16::from_be_bytes(self.array()?))
    }

    pub(crate) fn u32(&mut self) -> Result<u32> {
        Ok(u32::from_be_bytes(self.array()?))
    }

    pub(crate) fn u64(&mut self) -> Result<u64> {
        Ok(u64::from_be_bytes(self.array()?))
    }

    pub(crate) fn kind(&mut self) -> Result<Kind> {
        self.array()
    }

    pub(crate) fn u32_if(&mut self, flags: u32, flag: u32) -> Result<Option<u32>> {
        if flags & flag == 0 {
            return Ok(None);
        }
        self.u32().map(Some)
    }

    pub(crate) fn time(&mut self, version: u8) -> Result<u64> {
        match version {
            1 => self.u64(),
            _ => self.u32().map(u64::from),
        }
    }

    pub(crate) fn signed_time(&mut self, version: u8) -> Result<i64> {
        match version {
            1 => self.u64().map(u64::cast_signed),
            _ => self.u32().map(|time| i64::from(time.cast_signed())),
        }
    }

    pub(crate) fn skip_times(&mut self, version: u8, count: usize) -> Result<()> {
        for _ in 0..count {
            self.time(version)?;
        }
        Ok(())
    }

    fn array<const N: usize>(&mut self) -> Result<[u8; N]> {
        let bytes = self.take(N)?;
        let mut out = [0u8; N];
        out.copy_from_slice(bytes);
        Ok(out)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_reader_refuses_to_read_past_the_end() {
        let mut reader = Reader::new(&[0, 1, 2]);

        let read = reader.u32();

        assert!(read.is_err());
    }

    #[test]
    fn a_refused_read_leaves_the_bytes_for_the_next_one() {
        let mut reader = Reader::new(&[0, 7]);

        let refused = reader.u32();

        assert!(refused.is_err());
        assert_eq!(reader.u16().unwrap(), 7);
    }

    #[test]
    fn a_length_past_the_address_space_is_refused() {
        let mut reader = Reader::new(&[0, 1, 2]);
        reader.skip(1).unwrap();

        let read = reader.take(usize::MAX);

        assert!(read.is_err());
    }

    #[test]
    fn a_time_is_eight_bytes_in_version_one_and_four_in_any_other() {
        let bytes = [0xff; 8];

        let times = [0, 1, 2].map(|version| Reader::new(&bytes).time(version).unwrap());

        assert_eq!(times, [u64::from(u32::MAX), u64::MAX, u64::from(u32::MAX)]);
    }
}
