use kroma_primitives::language::{language_code, track_region};

use crate::model::{AudioStream, MediaItem};

const UNSAID: &str = "und";

/// A language a title's clip is heard in, and the audio track that speaks it.
#[derive(Clone, Debug, PartialEq, Eq)]
pub(super) struct Voice {
    pub track: u32,
    language: &'static str,
    region: Option<String>,
}

impl Voice {
    fn of(track: &AudioStream) -> Self {
        let language = track.language.as_deref().and_then(language_code);
        Self {
            track: track.index,
            language: language.unwrap_or(UNSAID),
            region: track.region.clone(),
        }
    }

    /// Tells its file from the title's other ones.
    pub fn name(&self) -> String {
        match &self.region {
            Some(region) => format!("{}-{region}", self.language),
            None => self.language.to_owned(),
        }
    }

    fn speaks_like(&self, other: &Self) -> bool {
        (self.language, &self.region) == (other.language, &other.region)
    }
}

/// The languages `item` can be heard in, that of its default track first. A
/// track whose language the file does not say counts only as the default one:
/// nobody can ask for it.
pub(super) fn voices(item: &MediaItem) -> Vec<Voice> {
    let tracks = tracks(item);
    let default = tracks.iter().find(|track| track.default).or(tracks.first());
    let known = tracks.iter().map(Voice::of).filter(|voice| voice.language != UNSAID);
    let mut voices: Vec<Voice> = Vec::new();
    for voice in default.map(Voice::of).into_iter().chain(known) {
        if !voices.iter().any(|held| held.speaks_like(&voice)) {
            voices.push(voice);
        }
    }
    voices
}

/// Every track of sound `item` is known to have.
pub(super) fn tracks(item: &MediaItem) -> &[AudioStream] {
    match item.audio_tracks.as_slice() {
        [] => item.audio.as_slice(),
        tracks => tracks,
    }
}

/// What a viewer who prefers `wanted` hears, as the player picks it: their
/// language, in their region's dub when there is one, else the default track.
pub(super) fn chosen<'a>(voices: &'a [Voice], wanted: Option<&str>) -> Option<&'a Voice> {
    let language = wanted.and_then(language_code);
    let region = track_region(wanted, None);
    let far = |voice: &&Voice| match (&region, &voice.region) {
        (Some(asked), Some(spoken)) if asked != spoken => 2,
        (Some(_), None) => 1,
        _ => 0,
    };
    let spoken = voices.iter().filter(|voice| Some(voice.language) == language);
    spoken.min_by_key(far).or(voices.first())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn track(index: u32, language: &str, region: Option<&str>) -> AudioStream {
        AudioStream {
            index,
            language: (!language.is_empty()).then(|| language.to_owned()),
            region: region.map(str::to_owned),
            ..AudioStream::default()
        }
    }

    fn film(audio_tracks: Vec<AudioStream>) -> MediaItem {
        MediaItem {
            audio_tracks,
            ..MediaItem::default()
        }
    }

    fn dubbed() -> Vec<Voice> {
        voices(&film(vec![
            track(0, "fre", Some("CA")),
            track(1, "fre", Some("FR")),
            AudioStream {
                default: true,
                ..track(2, "eng", None)
            },
            track(3, "eng", None),
            track(4, "", None),
        ]))
    }

    fn heard_by(wanted: Option<&str>) -> u32 {
        chosen(&dubbed(), wanted).unwrap().track
    }

    #[test]
    fn a_language_is_kept_once_a_dub_apart_and_the_default_track_comes_first() {
        let kept: Vec<(u32, String)> = dubbed()
            .iter()
            .map(|voice| (voice.track, voice.name()))
            .collect();

        let expected = [(2, "en"), (0, "fr-CA"), (1, "fr-FR")];
        assert_eq!(kept, expected.map(|(track, name)| (track, name.to_owned())));
    }

    #[test]
    fn a_viewer_hears_their_language_in_the_dub_of_their_region() {
        let heard = ["fr-FR", "fr-CA", "fr", "en-GB"].map(|wanted| heard_by(Some(wanted)));

        assert_eq!(heard, [1, 0, 0, 2]);
    }

    #[test]
    fn a_dub_that_names_no_region_comes_before_the_one_of_another_region() {
        let voices = voices(&film(vec![
            track(0, "fre", Some("CA")),
            track(1, "fre", None),
        ]));

        assert_eq!(chosen(&voices, Some("fr-FR")).unwrap().track, 1);
    }

    #[test]
    fn a_viewer_with_no_preference_or_one_the_film_does_not_speak_hears_its_default_track() {
        let heard = [None, Some("ja"), Some("none")].map(heard_by);

        assert_eq!(heard, [2; 3]);
    }

    #[test]
    fn a_film_that_names_no_language_is_heard_in_its_default_track_alone() {
        let unsaid = voices(&film(vec![track(0, "", None), track(1, "", None)]));

        assert_eq!((unsaid.len(), unsaid[0].name()), (1, "und".to_owned()));
        assert_eq!(chosen(&unsaid, Some("fr")).unwrap().track, 0);
        assert!(voices(&film(Vec::new())).is_empty());
    }

    #[test]
    fn a_film_whose_tracks_were_never_listed_is_heard_in_the_one_known() {
        let old = MediaItem {
            audio: Some(track(0, "fre", None)),
            ..MediaItem::default()
        };

        assert_eq!(voices(&old)[0].name(), "fr");
    }
}
