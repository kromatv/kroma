use super::*;
use kroma_media::hls::{AudioMode, VideoMode};

fn mode(video: VideoMode, audio: AudioMode) -> StreamMode {
    StreamMode::new(video, audio)
}

fn session(mode: StreamMode, anchor: u64, audio: u32) -> Session {
    Session {
        mode,
        anchor,
        audio,
    }
}

#[test]
fn a_session_is_addressed_by_its_mode_its_anchor_and_its_track() {
    let aac = mode(VideoMode::Copy, AudioMode::Aac);
    let night = mode(VideoMode::H264, AudioMode::AacNight);

    assert_eq!(
        session_path("abc123", session(aac, 30, 1)),
        "/api/items/abc123/hls/aac/30/1"
    );
    assert_eq!(
        session_path("tv:s1e2", session(aac, 0, 0)),
        "/api/items/tv:s1e2/hls/aac/0/0"
    );
    assert_eq!(
        session_path("abc123", session(night, 30, 1)),
        "/api/items/abc123/hls/h264-aac-night/30/1"
    );
}

#[test]
fn parse_mode_variants() {
    assert_eq!(
        StreamMode::parse("copy"),
        Some(mode(VideoMode::Copy, AudioMode::Copy))
    );
    assert_eq!(
        StreamMode::parse("aac"),
        Some(mode(VideoMode::Copy, AudioMode::Aac))
    );
    assert_eq!(
        StreamMode::parse("aac-standard"),
        Some(mode(VideoMode::Copy, AudioMode::AacStandard))
    );
    assert_eq!(
        StreamMode::parse("aac-night"),
        Some(mode(VideoMode::Copy, AudioMode::AacNight))
    );
    assert_eq!(
        StreamMode::parse("h264-copy"),
        Some(mode(VideoMode::H264, AudioMode::Copy))
    );
    assert_eq!(
        StreamMode::parse("h264-aac-standard"),
        Some(mode(VideoMode::H264, AudioMode::AacStandard))
    );
    assert_eq!(StreamMode::parse("bogus"), None);
}

// A redirect drops the query, so re-resolving the mode it names must be a
// no-op or the master would bounce forever.
#[test]
fn the_redirect_target_resolves_to_itself() {
    let asked = mode(VideoMode::Copy, AudioMode::Copy);
    let effective = asked
        .for_client_audio(Some("dts"), Some("aac"))
        .for_client_video(Some("hevc"), None, Some("h264"));
    assert_eq!(effective, mode(VideoMode::H264, AudioMode::Aac));
    assert_eq!(
        session_path("abc123", session(effective, 30, 1)),
        "/api/items/abc123/hls/h264-aac/30/1"
    );
    assert_eq!(
        effective
            .for_client_audio(Some("dts"), None)
            .for_client_video(Some("hevc"), None, None),
        effective
    );
}

#[test]
fn a_stream_the_server_cannot_open_says_whether_to_come_back() {
    assert_eq!(
        refused(Refusal::Busy).status(),
        StatusCode::SERVICE_UNAVAILABLE
    );
    assert_eq!(
        refused(Refusal::Unavailable).status(),
        StatusCode::INTERNAL_SERVER_ERROR
    );
}
