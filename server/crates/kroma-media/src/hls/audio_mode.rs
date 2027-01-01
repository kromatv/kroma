//! How the sound of one program is produced, and how that is spelled in the `{mode}`
//! of an address.

use kv1::{Form, Levels, Making};

/// One program's audio treatment: stream-copy, plain stereo-AAC transcode, or an
/// AAC transcode with a loudness filter (night-mode volume leveling for clients
/// with no local audio DSP, e.g. Tizen AVPlay). A filter always transcodes - a
/// stream copy cannot be filtered - so the filtered variants subsume `Aac`. Each
/// is also made for the six speakers of a home cinema, in Dolby Digital and in AAC,
/// which only KV1 does: ffmpeg makes the stereo of it.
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
    Room,
    RoomStandard,
    RoomNight,
    RoomBoost,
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
    const FORMS: [Form; 3] = [Form::Stereo, Form::Cinema, Form::Room];

    // The same sound in each of the forms, in the order of `FORMS`.
    const TWINS: [[Self; Self::FORMS.len()]; 4] = [
        [Self::Aac, Self::Ac3, Self::Room],
        [Self::AacStandard, Self::Ac3Standard, Self::RoomStandard],
        [Self::AacNight, Self::Ac3Night, Self::RoomNight],
        [Self::AacBoost, Self::Ac3Boost, Self::RoomBoost],
    ];

    pub(super) const TOKENS: [(Self, &str); 13] = [
        (Self::Copy, "copy"),
        (Self::Aac, "aac"),
        (Self::AacStandard, "aac-standard"),
        (Self::AacNight, "aac-night"),
        (Self::AacBoost, "aac-boost"),
        (Self::Ac3, "ac3"),
        (Self::Ac3Standard, "ac3-standard"),
        (Self::Ac3Night, "ac3-night"),
        (Self::Ac3Boost, "ac3-boost"),
        (Self::Room, "aac6"),
        (Self::RoomStandard, "aac6-standard"),
        (Self::RoomNight, "aac6-night"),
        (Self::RoomBoost, "aac6-boost"),
    ];

    pub(super) fn parse(token: &str) -> Option<Self> {
        let mut tokens = Self::TOKENS.into_iter();
        tokens
            .find(|(_, own)| *own == token)
            .map(|(audio, _)| audio)
    }

    pub(super) const fn token(self) -> &'static str {
        Self::TOKENS[self as usize].1
    }

    /// The form it is made in, or `None` where it is copied.
    pub(super) fn form(self) -> Option<Form> {
        let places = Self::TWINS
            .iter()
            .filter_map(|twins| twins.iter().position(|twin| *twin == self));
        places.map(|place| Self::FORMS[place]).next()
    }

    /// The same sound in another `form`, where it is made and not copied.
    pub(super) fn made_in(self, form: Form) -> Self {
        let place = Self::FORMS.iter().position(|one| *one == form);
        let twins = Self::TWINS.iter().find(|twins| twins.contains(&self));
        twins.zip(place).map_or(self, |(twins, place)| twins[place])
    }

    /// The same made louder, where it is not levelled already.
    pub(super) fn louder(self) -> Self {
        match self.levels() {
            Some(_) => self,
            None => Self::AacBoost.made_in(self.form().unwrap_or(Form::Stereo)),
        }
    }

    /// How it is made, or `None` where it is copied. Films whose `speech` is known
    /// are made as loud as each other: by the sound where it is levelled, and by
    /// what a receiver is told where it is not.
    pub(crate) fn making(self, speech: Option<f64>) -> Option<Making> {
        let form = self.form()?;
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
        match self.made_in(Form::Stereo) {
            Self::AacStandard => Some(STANDARD),
            Self::AacNight => Some(NIGHT),
            Self::AacBoost => Some(BOOST),
            _ => None,
        }
    }

    // Tuned to match the client Web Audio compressor (packages/ui
    // `audio-filter.ts`) so every engine sounds the same.
    pub(super) fn filter_chain(self) -> Option<&'static str> {
        match self.made_in(Form::Stereo) {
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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_mode_is_spelled_at_its_own_place() {
        for (at, (audio, token)) in AudioMode::TOKENS.into_iter().enumerate() {
            assert_eq!((audio as usize, audio.token()), (at, token));
        }
    }

    #[test]
    fn a_sound_for_six_speakers_is_made_like_its_twin_for_two() {
        for twins in AudioMode::TWINS {
            let [two, others @ ..] = twins;
            let made = two.making(Some(-20.0)).expect("made");
            assert_eq!(made.form, Form::Stereo);

            for (six, form) in others.into_iter().zip([Form::Cinema, Form::Room]) {
                let twin = six.making(Some(-20.0)).expect("made");

                assert_eq!((two.made_in(form), six.made_in(Form::Stereo)), (six, two));
                assert_eq!(twin.form, form);
                assert_eq!((made.levels, made.speech), (twin.levels, twin.speech));
                assert_eq!(two.filter_chain(), six.filter_chain());
            }
        }
        assert_eq!(AudioMode::Copy.made_in(Form::Cinema), AudioMode::Copy);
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
        assert!(
            AudioMode::AacStandard
                .filter_chain()
                .unwrap()
                .contains("ratio=4")
        );
        assert!(
            AudioMode::AacNight
                .filter_chain()
                .unwrap()
                .contains("ratio=8")
        );
    }
}
