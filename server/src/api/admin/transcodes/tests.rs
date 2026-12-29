use kroma_media::hls::Resting;

use super::*;

#[test]
fn a_picture_at_rest_or_copied_as_it_is_occupies_no_encoder() {
    let encoded = Transcode {
        transcodes_video: true,
        ..Transcode::default()
    };
    let at_rest = Transcode {
        resting: Some(Resting::FarAhead),
        ..encoded.clone()
    };

    let live = [encoded, at_rest, Transcode::default()];

    assert_eq!(encoding(&live), 1);
}
