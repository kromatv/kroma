//! Which audio tracks the download stream-copies and which it re-encodes.

use kroma_media::offline::{Audio, Sound};

// Copy-safe means fMP4-muxable (mirrors the clients' `FMP4_COPY_CODECS`) AND, when
// the client declared a `copy` set, present in it - Android phones usually lack
// Dolby decoders and send `aac`, iOS sends `aac,ac3,eac3`.
fn download_copies_audio(codec: Option<&str>, client_set: Option<&str>) -> bool {
    let Some(codec) = codec else { return false };
    if !matches!(codec, "aac" | "ac3" | "eac3") {
        return false;
    }
    match client_set {
        None => true,
        Some(set) => set.split(',').any(|c| c.trim().eq_ignore_ascii_case(codec)),
    }
}

// Every track rides along in stream order: AVFoundation synthesizes local audio
// selection from the MP4 muxer's single alternate group, so offline pickers select
// by ordinal.
pub(super) fn download_audio(
    tracks: &[crate::model::AudioStream],
    fallback_codec: Option<&str>,
    client_set: Option<&str>,
) -> Audio {
    let sound = |codec| match download_copies_audio(codec, client_set) {
        true => Sound::Copied,
        false => Sound::Stereo,
    };
    if tracks.is_empty() {
        return Audio::First(sound(fallback_codec));
    }
    let mut kept: Vec<(u32, Sound)> = tracks
        .iter()
        .map(|track| (track.index, sound(Some(track.codec.as_str()))))
        .collect();
    kept.sort_by_key(|(index, _)| *index);
    Audio::Tracks(kept)
}

pub(super) fn kept_tracks(
    tracks: &[crate::model::AudioStream],
    keep: Option<&str>,
) -> Vec<crate::model::AudioStream> {
    let wanted: Vec<u32> = keep
        .into_iter()
        .flat_map(|set| set.split(','))
        .filter_map(|index| index.trim().parse().ok())
        .collect();
    let kept: Vec<_> = tracks
        .iter()
        .filter(|t| wanted.contains(&t.index))
        .cloned()
        .collect();
    if kept.is_empty() {
        return tracks.to_vec();
    }
    kept
}

pub(super) fn kept_indices(
    tracks: &[crate::model::AudioStream],
    keep: Option<&str>,
) -> Option<Vec<u32>> {
    let kept = kept_tracks(tracks, keep);
    (kept.len() < tracks.len()).then(|| indices(&kept))
}

fn indices(tracks: &[crate::model::AudioStream]) -> Vec<u32> {
    tracks.iter().map(|t| t.index).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn track(index: u32, codec: &str) -> crate::model::AudioStream {
        crate::model::AudioStream {
            index,
            codec: codec.into(),
            ..crate::model::AudioStream::default()
        }
    }

    #[test]
    fn download_copy_gate_honors_safe_set_and_client_set() {
        assert!(download_copies_audio(Some("eac3"), None));
        assert!(!download_copies_audio(Some("dts"), None));
        assert!(!download_copies_audio(None, None));
        assert!(download_copies_audio(Some("aac"), Some("aac")));
        assert!(!download_copies_audio(Some("eac3"), Some("aac")));
        assert!(download_copies_audio(Some("ac3"), Some("aac, AC3")));
        assert!(!download_copies_audio(Some("aac"), Some("")));
        assert!(!download_copies_audio(Some("eac3"), Some("")));
    }

    #[test]
    fn a_download_that_names_no_tracks_keeps_every_one() {
        let tracks = [track(0, "eac3"), track(1, "aac")];

        assert_eq!(indices(&kept_tracks(&tracks, None)), [0, 1]);
        assert_eq!(indices(&kept_tracks(&tracks, Some(""))), [0, 1]);
    }

    #[test]
    fn a_download_keeps_only_the_tracks_it_names() {
        let tracks = [track(0, "eac3"), track(1, "aac"), track(2, "ac3")];

        assert_eq!(indices(&kept_tracks(&tracks, Some("2, 0"))), [0, 2]);
    }

    #[test]
    fn only_a_download_that_drops_a_track_names_the_ones_it_keeps() {
        let tracks = [track(0, "eac3"), track(1, "aac")];

        assert_eq!(kept_indices(&tracks, Some("1")), Some(vec![1]));
        assert_eq!(kept_indices(&tracks, Some("0,1")), None);
        assert_eq!(kept_indices(&tracks, None), None);
    }

    #[test]
    fn a_download_that_names_only_tracks_the_title_lacks_keeps_every_one() {
        let tracks = [track(0, "eac3"), track(1, "aac")];

        assert_eq!(indices(&kept_tracks(&tracks, Some("7,x"))), [0, 1]);
    }

    #[test]
    fn a_title_nobody_probed_keeps_its_first_track_by_the_codec_it_says() {
        assert_eq!(download_audio(&[], Some("aac"), None), Audio::First(Sound::Copied));
        assert_eq!(download_audio(&[], Some("dts"), None), Audio::First(Sound::Stereo));
        assert_eq!(download_audio(&[], None, None), Audio::First(Sound::Stereo));
    }

    #[test]
    fn a_track_no_phone_plays_out_of_an_mp4_is_made_stereo() {
        let tracks = [track(0, "eac3"), track(1, "dts"), track(2, "aac")];

        let kept = [(0, Sound::Copied), (1, Sound::Stereo), (2, Sound::Copied)];
        assert_eq!(download_audio(&tracks, Some("eac3"), None), Audio::Tracks(kept.to_vec()));
    }

    #[test]
    fn a_client_that_names_what_it_plays_gets_the_rest_in_stereo_by_index() {
        let tracks = [track(1, "aac"), track(0, "eac3")];

        let kept = [(0, Sound::Stereo), (1, Sound::Copied)];
        assert_eq!(download_audio(&tracks, None, Some("aac")), Audio::Tracks(kept.to_vec()));
    }
}
