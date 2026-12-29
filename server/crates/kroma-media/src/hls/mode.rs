//! How a program is produced on each axis, and the `{mode}` URL path segment
//! that spells it. The token is also part of the session key, so every distinct
//! value is another ffmpeg and another copy of the segments on disk.

use kv1::{Form, Levels, Making};

/// The boxes a downscale fits the picture inside. A BOX rather than a height,
/// because a decoder's ceiling is two numbers and scope content hits the width
/// one first: 3840x1604 is under a 1920-tall limit and still four times too wide.
/// A closed set, because the box is part of the session key and every distinct
/// value is another ffmpeg and another copy of the segments on disk.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Rung {
    P1080,
    P720,
}

impl Rung {
    /// Width, height. The picture keeps its aspect and fits INSIDE this, so a
    /// scope frame comes out wider and shorter than the box.
    pub const fn box_size(self) -> (u32, u32) {
        match self {
            Self::P1080 => (1920, 1080),
            Self::P720 => (1280, 720),
        }
    }

    /// The largest rung that fits inside a decoder capped at `max`, or None when
    /// even the smallest does not (a device no downscale reaches).
    pub(super) fn under(max: (u32, u32)) -> Option<Self> {
        [Self::P1080, Self::P720].into_iter().find(|r| {
            let (w, h) = r.box_size();
            w <= max.0 && h <= max.1
        })
    }

    const fn token(self) -> &'static str {
        match self {
            Self::P1080 => "h264-1080-",
            Self::P720 => "h264-720-",
        }
    }

    // The token without the trailing separator the audio axis is joined by.
    pub(super) fn label(self) -> &'static str {
        self.token().trim_end_matches('-')
    }
}

/// One program's video treatment: stream-copy, a transcode to the 8-bit H.264
/// every target decodes, or that transcode scaled down to a rung the client's
/// decoder accepts. A picture is orders of magnitude dearer to re-encode than a
/// soundtrack, so [`StreamMode::for_client_video`] is the only thing that ever
/// reaches past `Copy`.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum VideoMode {
    Copy,
    H264,
    H264At(Rung),
}

impl VideoMode {
    const LONGEST_TOKEN_FIRST: [Self; 4] = [
        Self::H264At(Rung::P1080),
        Self::H264At(Rung::P720),
        Self::H264,
        Self::Copy,
    ];

    /// The box the picture is fitted inside, or None where it keeps its own size.
    pub const fn box_size(self) -> Option<(u32, u32)> {
        match self {
            Self::H264At(rung) => Some(rung.box_size()),
            Self::Copy | Self::H264 => None,
        }
    }

    const fn token(self) -> &'static str {
        match self {
            Self::Copy => "",
            Self::H264 => H264_PREFIX,
            Self::H264At(rung) => rung.token(),
        }
    }
}

/// One program's audio treatment: stream-copy, plain stereo-AAC transcode, or an
/// AAC transcode with a loudness filter (night-mode volume leveling for clients
/// with no local audio DSP, e.g. Tizen AVPlay). A filter always transcodes - a
/// stream copy cannot be filtered - so the filtered variants subsume `Aac`. Each
/// has a twin in Dolby Digital for the six speakers of a home cinema, which only
/// KV1 makes: ffmpeg makes the stereo of it.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum AudioMode {
    Copy,
    Aac,
    AacStandard,
    AacNight,
    AacBoost,
    Ac3,
    Ac3Standard,
    Ac3Night,
    Ac3Boost,
}

const STANDARD: Levels = Levels {
    before: 1.0,
    threshold: 0.063,
    ratio: 4.0,
    attack: 10.0,
    release: 250.0,
    knee: 6.0,
    gain: 1.4,
};

const NIGHT: Levels = Levels {
    before: 1.0,
    threshold: 0.04,
    ratio: 8.0,
    attack: 4.0,
    release: 250.0,
    knee: 5.0,
    gain: 0.9,
};

const BOOST: Levels = Levels {
    before: 1.0,
    threshold: 0.404,
    ratio: 20.0,
    attack: 1.0,
    release: 80.0,
    knee: 1.0,
    gain: 1.75,
};

impl AudioMode {
    const ALL: [Self; 9] = [
        Self::Copy,
        Self::Aac,
        Self::AacStandard,
        Self::AacNight,
        Self::AacBoost,
        Self::Ac3,
        Self::Ac3Standard,
        Self::Ac3Night,
        Self::Ac3Boost,
    ];

    const TWINS: [(Self, Self); 4] = [
        (Self::Aac, Self::Ac3),
        (Self::AacStandard, Self::Ac3Standard),
        (Self::AacNight, Self::Ac3Night),
        (Self::AacBoost, Self::Ac3Boost),
    ];

    pub(super) const fn token(self) -> &'static str {
        match self {
            Self::Copy => "copy",
            Self::Aac => "aac",
            Self::AacStandard => "aac-standard",
            Self::AacNight => "aac-night",
            Self::AacBoost => "aac-boost",
            Self::Ac3 => "ac3",
            Self::Ac3Standard => "ac3-standard",
            Self::Ac3Night => "ac3-night",
            Self::Ac3Boost => "ac3-boost",
        }
    }

    /// The same sound for six speakers, where it is made and not copied.
    pub(super) fn on_six(self) -> Self {
        let mut twins = Self::TWINS.into_iter();
        twins.find(|(two, _)| *two == self).map_or(self, |(_, six)| six)
    }

    /// The same sound for two speakers.
    pub(super) fn on_two(self) -> Self {
        let mut twins = Self::TWINS.into_iter();
        twins.find(|(_, six)| *six == self).map_or(self, |(two, _)| two)
    }

    /// How it is made, or `None` where it is copied. Films whose `speech` is known
    /// are made as loud as each other: by the sound where it is levelled, and by
    /// what a receiver is told where it is not.
    pub(super) fn making(self, speech: Option<f64>) -> Option<Making> {
        let form = match self {
            Self::Copy => return None,
            _ if self.on_two() != self => Form::Cinema,
            _ => Form::Stereo,
        };
        let before = speech.map_or(1.0, evened);
        let levels = self.levels().map(|levels| Levels { before, ..levels });
        Some(Making {
            form,
            speech: speech.filter(|_| levels.is_none()),
            levels,
        })
    }

    pub(super) fn transcode(self) -> bool {
        !matches!(self, Self::Copy)
    }

    /// [`Self::filter_chain`] for sound that is made without ffmpeg.
    fn levels(self) -> Option<Levels> {
        match self.on_two() {
            Self::AacStandard => Some(STANDARD),
            Self::AacNight => Some(NIGHT),
            Self::AacBoost => Some(BOOST),
            _ => None,
        }
    }

    // Tuned to match the client Web Audio compressor (packages/ui
    // `audio-filter.ts`) so every engine sounds the same.
    pub(super) fn filter_chain(self) -> Option<&'static str> {
        match self.on_two() {
            Self::AacStandard => {
                Some("acompressor=threshold=0.063:ratio=4:attack=10:release=250:knee=6:makeup=1.4")
            }
            Self::AacNight => {
                Some("acompressor=threshold=0.04:ratio=8:attack=4:release=250:knee=5,volume=0.9")
            }
            // Louder by 1.75, and held under -3 dB: the threshold is that level before the gain.
            Self::AacBoost => {
                Some("acompressor=threshold=0.404:ratio=20:attack=1:release=80:knee=1:makeup=1.75")
            }
            _ => None,
        }
    }
}

/// What a film whose `speech` is as loud as that, in LUFS, is multiplied by to be
/// as loud as most, which is what the levels are tuned for.
pub(super) fn evened(speech: f64) -> f64 {
    const MOST: f64 = -27.0;
    const QUIETER: f64 = -10.0;
    const LOUDER: f64 = 12.0;
    let decibels = (MOST - speech).clamp(QUIETER, LOUDER);
    10f64.powf(decibels / 20.0)
}

/// How one program is produced, on both axes. They are independent: a device can
/// decode the picture and not the soundtrack, or the reverse.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub struct StreamMode {
    pub video: VideoMode,
    pub audio: AudioMode,
}

// The video axis is spelled as a prefix on the audio token, so every URL minted
// before the axis existed still parses - and still means a video stream copy.
const H264_PREFIX: &str = "h264-";

impl StreamMode {
    pub const fn new(video: VideoMode, audio: AudioMode) -> Self {
        StreamMode { video, audio }
    }

    /// Parse the `{mode}` URL path segment (also the token used in session keys).
    pub fn parse(s: &str) -> Option<Self> {
        let (video, rest) = VideoMode::LONGEST_TOKEN_FIRST
            .into_iter()
            .find_map(|video| Some((video, s.strip_prefix(video.token())?)))?;
        let audio = AudioMode::ALL
            .into_iter()
            .find(|audio| audio.token() == rest)?;
        Some(Self::new(video, audio))
    }

    /// The mode of a client that asks for more sound than the film has. One that
    /// is levelled already stays as it is.
    pub fn louder(self) -> Self {
        match self.audio {
            AudioMode::Copy | AudioMode::Aac => self.with(AudioMode::AacBoost),
            AudioMode::Ac3 => self.with(AudioMode::Ac3Boost),
            _ => self,
        }
    }

    fn with(self, audio: AudioMode) -> Self {
        Self { audio, ..self }
    }

    // Inverse of `parse`; emitted by the client URL builder in `packages/client media.ts`.
    pub fn token(self) -> String {
        format!("{}{}", self.video.token(), self.audio.token())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const VIDEO_MODES: [VideoMode; 4] = [
        VideoMode::Copy,
        VideoMode::H264,
        VideoMode::H264At(Rung::P1080),
        VideoMode::H264At(Rung::P720),
    ];
    #[test]
    fn mode_tokens_round_trip() {
        for video in VIDEO_MODES {
            for audio in AudioMode::ALL {
                let mode = StreamMode::new(video, audio);
                assert_eq!(StreamMode::parse(&mode.token()), Some(mode));
            }
        }
        assert_eq!(StreamMode::parse("bogus"), None);
        assert_eq!(StreamMode::parse("h264-"), None);
        assert_eq!(StreamMode::parse("h264-bogus"), None);
    }

    #[test]
    fn a_token_with_no_video_prefix_still_means_a_video_copy() {
        for (token, audio) in [
            ("copy", AudioMode::Copy),
            ("aac", AudioMode::Aac),
            ("aac-standard", AudioMode::AacStandard),
            ("aac-night", AudioMode::AacNight),
            ("aac-boost", AudioMode::AacBoost),
            ("ac3", AudioMode::Ac3),
            ("ac3-standard", AudioMode::Ac3Standard),
            ("ac3-night", AudioMode::Ac3Night),
            ("ac3-boost", AudioMode::Ac3Boost),
        ] {
            assert_eq!(
                StreamMode::parse(token),
                Some(StreamMode::new(VideoMode::Copy, audio))
            );
        }
    }

    #[test]
    fn sound_is_made_louder_where_it_is_not_levelled_already() {
        for (asked, louder) in [
            (AudioMode::Copy, AudioMode::AacBoost),
            (AudioMode::Aac, AudioMode::AacBoost),
            (AudioMode::AacNight, AudioMode::AacNight),
            (AudioMode::Ac3, AudioMode::Ac3Boost),
        ] {
            assert_eq!(StreamMode::new(VideoMode::H264, asked).louder().audio, louder);
        }
    }

    #[test]
    fn the_video_axis_is_a_prefix_on_the_audio_token() {
        assert_eq!(
            StreamMode::new(VideoMode::H264, AudioMode::Copy).token(),
            "h264-copy"
        );
        assert_eq!(
            StreamMode::new(VideoMode::H264, AudioMode::AacNight).token(),
            "h264-aac-night"
        );
    }

    #[test]
    fn a_picture_is_scaled_to_the_largest_box_that_fits_both_ways() {
        for (decoder, rung) in [
            ((1920, 1080), Some(Rung::P1080)),
            ((1919, 1080), Some(Rung::P720)),
            ((1920, 1079), Some(Rung::P720)),
            ((1280, 720), Some(Rung::P720)),
            ((1280, 719), None),
            ((1279, 720), None),
        ] {
            assert_eq!(Rung::under(decoder), rung, "{decoder:?}");
        }
    }

    #[test]
    fn a_sound_for_six_speakers_is_made_like_its_twin_for_two() {
        for (two, six) in AudioMode::TWINS {
            let [made, twin] = [two, six].map(|mode| mode.making(Some(-20.0)).expect("made"));

            assert_eq!((two.on_six(), six.on_two()), (six, two));
            assert_eq!((made.form, twin.form), (Form::Stereo, Form::Cinema));
            assert_eq!((made.levels, made.speech), (twin.levels, twin.speech));
            assert_eq!(two.filter_chain(), six.filter_chain());
        }
        assert_eq!(AudioMode::Copy.on_six(), AudioMode::Copy);
        assert_eq!(AudioMode::Copy.making(None), None);
    }

    #[test]
    fn a_film_is_evened_by_its_sound_where_it_is_levelled_and_told_where_it_is_not() {
        let plain = AudioMode::Ac3.making(Some(-21.0)).expect("made");
        let levelled = AudioMode::Ac3Night.making(Some(-21.0)).expect("made");
        let unknown = AudioMode::Ac3Night.making(None).expect("made");

        assert_eq!((plain.levels, plain.speech), (None, Some(-21.0)));
        assert_eq!(levelled.speech, None);
        let before = |making: Making| making.levels.expect("levels").before;
        assert!((before(levelled) - 0.501).abs() < 0.001);
        assert_eq!(before(unknown), 1.0);
    }

    #[test]
    fn a_film_is_made_louder_or_quieter_only_so_far() {
        let decibels = |speech: f64| (20.0 * evened(speech).log10()).round();

        let evened = [-27.0, -30.0, -24.0, -60.0, -5.0].map(decibels);

        assert_eq!(evened, [0.0, 3.0, -3.0, 12.0, -10.0]);
    }

    #[test]
    fn filtered_modes_transcode_with_a_chain() {
        assert!(!AudioMode::Copy.transcode());
        assert!(AudioMode::Aac.transcode());
        assert!(AudioMode::Aac.filter_chain().is_none());
        assert!(AudioMode::AacStandard.transcode());
        assert!(AudioMode::AacStandard
            .filter_chain()
            .unwrap()
            .contains("ratio=4"));
        assert!(AudioMode::AacNight
            .filter_chain()
            .unwrap()
            .contains("ratio=8"));
    }
}
