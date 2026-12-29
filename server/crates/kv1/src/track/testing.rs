use super::{Codec, Kind, NO_LANGUAGE, Track};

/// A track of `codec` on a clock of milliseconds, of which nothing else is said.
pub(crate) fn track(codec: Codec) -> Track {
    let is_picture = matches!(codec, Codec::H264 | Codec::H265 | Codec::Av1 | Codec::Vp9);
    Track {
        codec,
        kind: if is_picture {
            Kind::Picture
        } else {
            Kind::Sound
        },
        config: Vec::new(),
        scale: 1000,
        size: (1920, 1080),
        described: Vec::new(),
        rate: 48_000,
        channels: 2,
        lasting: 0,
        late: 0,
        prefix: Vec::new(),
        number: 1,
        language: NO_LANGUAGE,
        weight: None,
    }
}
