use super::boxes::Kind;

#[derive(Default)]
pub(crate) struct Body(pub(crate) Vec<u8>);

impl Body {
    pub(crate) fn u16(&mut self, v: u16) -> &mut Self {
        self.bytes(&v.to_be_bytes())
    }

    pub(crate) fn u32(&mut self, v: u32) -> &mut Self {
        self.bytes(&v.to_be_bytes())
    }

    pub(crate) fn time(&mut self, version: u8, v: u64) -> &mut Self {
        match version {
            1 => self.bytes(&v.to_be_bytes()),
            _ => self.u32(v as u32),
        }
    }

    pub(crate) fn zeros(&mut self, n: usize) -> &mut Self {
        self.0.resize(self.0.len() + n, 0);
        self
    }

    pub(crate) fn bytes(&mut self, v: &[u8]) -> &mut Self {
        self.0.extend_from_slice(v);
        self
    }
}

pub(crate) fn time_version(duration: u64) -> u8 {
    u8::from(duration > u64::from(u32::MAX))
}

pub(crate) fn boxed(kind: &Kind, parts: &[&[u8]]) -> Vec<u8> {
    let len = 8 + parts.iter().map(|p| p.len()).sum::<usize>();
    let mut out = Vec::with_capacity(len);
    out.extend_from_slice(&(len as u32).to_be_bytes());
    out.extend_from_slice(kind);
    for part in parts {
        out.extend_from_slice(part);
    }
    out
}

pub(crate) fn full_box(kind: &Kind, (version, flags): (u8, u32), body: &[u8]) -> Vec<u8> {
    let head = ((u32::from(version) << 24) | (flags & 0x00ff_ffff)).to_be_bytes();
    boxed(kind, &[&head, body])
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_time_needs_the_long_version_only_past_thirty_two_bits() {
        let last_short = u64::from(u32::MAX);

        let versions = [0, last_short, last_short + 1].map(time_version);

        assert_eq!(versions, [0, 0, 1]);
    }

    #[test]
    fn a_time_is_written_as_wide_as_its_version_says() {
        let written = [0, 1].map(|version| {
            let mut body = Body::default();
            body.time(version, 7);
            body.0
        });

        assert_eq!(written[0], [0, 0, 0, 7]);
        assert_eq!(written[1], [0, 0, 0, 0, 0, 0, 0, 7]);
    }

    #[test]
    fn a_full_box_opens_with_its_length_its_kind_its_version_and_its_flags() {
        let written = full_box(b"tkhd", (1, 0xff00_0003), &[9]);

        assert_eq!(
            written,
            [&[0, 0, 0, 13][..], b"tkhd", &[1, 0, 0, 3], &[9]].concat()
        );
    }
}
