use std::path::Path;

use axum::body::to_bytes;
use kroma_module_wire::{AudioStream, VideoStream};

use super::*;
use crate::hls::{AudioMode, Rung, VideoMode};
use crate::meter::Unmetered;

const COPY: StreamMode = StreamMode::new(VideoMode::Copy, AudioMode::Copy);

fn video(codec: &str, width: u32, height: u32, bit_depth: Option<u32>) -> VideoStream {
    VideoStream {
        codec: codec.into(),
        width: Some(width),
        height: Some(height),
        bit_depth,
        ..VideoStream::default()
    }
}

fn audio(index: u32, codec: &str) -> AudioStream {
    AudioStream {
        index,
        codec: codec.into(),
        channels: Some(2),
        language: Some("eng".into()),
        default: index == 0,
        ..AudioStream::default()
    }
}

fn program<'a>(video: Option<&'a VideoStream>, tracks: &'a [AudioStream]) -> Program<'a> {
    Program {
        id: "it1",
        video,
        audio_tracks: tracks,
        duration_ms: Some(8_000),
        engine: VideoEngine::Ffmpeg,
        speech: None,
    }
}

fn engine(root: &Path) -> HlsEngine {
    HlsEngine::new(root.join("hls"), 2, 0)
}

async fn body_of(resp: Response) -> String {
    let bytes = to_bytes(resp.into_body(), 1 << 20).await.expect("read the body");
    String::from_utf8(bytes.to_vec()).expect("a text body")
}

#[test]
fn a_client_that_declares_nothing_is_served_the_mode_it_asked_for() {
    let tracks = [audio(0, "eac3")];
    let hevc = video("hevc", 3840, 2160, Some(10));

    let mode = program(Some(&hevc), &tracks).effective_mode(COPY, 0, &ClientDecoders::default());

    assert_eq!(mode, COPY);
}

#[test]
fn a_sound_the_device_cannot_decode_is_transcoded_rather_than_played_silent() {
    let tracks = [audio(0, "aac"), audio(1, "eac3")];
    let h264 = video("h264", 1920, 1080, Some(8));
    let declared = ClientDecoders {
        copy: Some("aac,mp3".into()),
        video: Some("h264".into()),
        ..Default::default()
    };

    let kept = program(Some(&h264), &tracks).effective_mode(COPY, 0, &declared);
    let refused = program(Some(&h264), &tracks).effective_mode(COPY, 1, &declared);

    assert_eq!(kept.audio, AudioMode::Copy);
    assert_eq!(refused.audio, AudioMode::Aac);
}

#[test]
fn a_picture_the_device_cannot_draw_is_re_encoded_rather_than_played_black() {
    let tracks = [audio(0, "aac")];
    let hevc = video("hevc", 1920, 1080, Some(10));
    let declared = ClientDecoders {
        copy: Some("aac".into()),
        video: Some("h264".into()),
        ..Default::default()
    };

    let mode = program(Some(&hevc), &tracks).effective_mode(COPY, 0, &declared);

    assert_eq!(mode.video, VideoMode::H264);
    assert_eq!(mode.audio, AudioMode::Copy);
}

#[test]
fn a_frame_over_what_the_decoder_takes_comes_down_to_a_rung_under_it() {
    let tracks = [audio(0, "aac")];
    let uhd = video("h264", 3840, 2160, Some(8));
    let declared = ClientDecoders {
        video: Some("h264".into()),
        maxw: Some(1920),
        maxh: Some(1080),
        ..Default::default()
    };

    let mode = program(Some(&uhd), &tracks).effective_mode(COPY, 0, &declared);

    assert_eq!(mode.video, VideoMode::H264At(Rung::P1080));
}

#[test]
fn a_4k_picture_the_device_cannot_draw_is_made_again_at_1080p_with_kv1() {
    let tracks = [audio(0, "aac")];
    let uhd = video("hevc", 3840, 2160, Some(10));
    let declared = ClientDecoders {
        video: Some("h264".into()),
        ..Default::default()
    };

    let on_ffmpeg = program(Some(&uhd), &tracks);
    let on_kv1 = Program { engine: VideoEngine::Kv1, ..program(Some(&uhd), &tracks) };

    assert_eq!(on_kv1.effective_mode(COPY, 0, &declared).video, VideoMode::H264At(Rung::P1080));
    assert_eq!(on_ffmpeg.effective_mode(COPY, 0, &declared).video, VideoMode::H264);
}

fn on_six(codec: &str) -> [AudioStream; 1] {
    [AudioStream {
        channels: Some(6),
        ..audio(0, codec)
    }]
}

fn heard(program: &Program<'_>, asked: AudioMode, copy: &str) -> AudioMode {
    let declared = ClientDecoders {
        copy: Some(copy.into()),
        ..Default::default()
    };
    let asked = StreamMode::new(VideoMode::Copy, asked);
    program.effective_mode(asked, 0, &declared).audio
}

#[test]
fn a_tv_that_reads_dolby_is_given_six_speakers_where_the_film_has_them() {
    const DOLBY: &str = "aac,ac3,eac3";
    let (dts, stereo, dolby) = (on_six("dts"), [audio(0, "opus")], on_six("eac3"));
    let kv1 = |tracks| Program { engine: VideoEngine::Kv1, ..program(None, tracks) };

    for (tracks, asked, copy, given) in [
        (&dts, AudioMode::Copy, DOLBY, AudioMode::Ac3),
        (&dolby, AudioMode::AacNight, DOLBY, AudioMode::Ac3Night),
        (&dolby, AudioMode::Copy, DOLBY, AudioMode::Copy),
        (&dts, AudioMode::Copy, "aac,opus", AudioMode::Aac),
        (&stereo, AudioMode::AacStandard, DOLBY, AudioMode::AacStandard),
    ] {
        assert_eq!(heard(&kv1(tracks), asked, copy), given, "{asked:?} {copy}");
    }
    assert_eq!(heard(&program(None, &dts), AudioMode::Ac3Boost, DOLBY), AudioMode::AacBoost);
}

#[test]
fn a_browser_with_six_speakers_is_given_aac_for_each_of_them() {
    const ROOM: &str = "aac,aac6";
    let (dolby, stereo) = (on_six("eac3"), [audio(0, "opus")]);
    let kv1 = |tracks| Program { engine: VideoEngine::Kv1, ..program(None, tracks) };

    for (tracks, asked, copy, given) in [
        (&dolby, AudioMode::Aac, "aac6", AudioMode::Room),
        (&dolby, AudioMode::Copy, ROOM, AudioMode::Room),
        (&dolby, AudioMode::AacNight, ROOM, AudioMode::RoomNight),
        (&dolby, AudioMode::Aac, "aac6,ac3", AudioMode::Ac3),
        (&dolby, AudioMode::Room, "aac", AudioMode::Aac),
        (&stereo, AudioMode::Aac, ROOM, AudioMode::Aac),
    ] {
        assert_eq!(heard(&kv1(tracks), asked, copy), given, "{asked:?} {copy}");
    }
    assert_eq!(heard(&program(None, &dolby), AudioMode::Aac, ROOM), AudioMode::Aac);
}

#[test]
fn a_player_sent_to_a_sound_for_six_speakers_keeps_it() {
    let tracks = on_six("dts");
    let on_kv1 = Program { engine: VideoEngine::Kv1, ..program(None, &tracks) };

    for audio in [AudioMode::Ac3Night, AudioMode::Room, AudioMode::Aac, AudioMode::Copy] {
        let asked = StreamMode::new(VideoMode::Copy, audio);

        assert_eq!(on_kv1.effective_mode(asked, 0, &ClientDecoders::default()), asked);
    }
}

#[test]
fn a_picture_that_is_made_again_comes_with_two_speakers() {
    let tracks = on_six("dts");
    let declared = ClientDecoders {
        copy: Some("ac3".into()),
        video: Some("h264".into()),
        ..Default::default()
    };
    let hevc = video("hevc", 1920, 1080, Some(10));
    let on_kv1 = Program { engine: VideoEngine::Kv1, ..program(Some(&hevc), &tracks) };

    let mode = on_kv1.effective_mode(COPY, 0, &declared);

    assert_eq!(mode, StreamMode::new(VideoMode::H264, AudioMode::Aac));
}

#[test]
fn only_kv1_is_told_how_loud_speech_is() {
    let credential = Credential::new("t", None);
    let wanted = Wanted {
        input: "film.mkv",
        session: START,
        opener: None,
        credential: &credential,
    };
    let on = |engine| Program { engine, speech: Some(-23.0), ..program(None, &[]) };

    let told = [VideoEngine::Ffmpeg, VideoEngine::Kv1].map(|engine| on(engine).asked(&wanted).speech);

    assert_eq!(told, [None, Some(-23.0)]);
}

#[test]
fn a_program_with_no_probed_picture_has_no_frame_to_fit() {
    let tracks = [audio(0, "aac")];
    let declared = ClientDecoders {
        maxw: Some(640),
        maxh: Some(360),
        ..Default::default()
    };

    let mode = program(None, &tracks).effective_mode(COPY, 0, &declared);

    assert_eq!(mode, COPY);
}

const START: Session = Session {
    mode: COPY,
    anchor: 0,
    audio: 0,
};

fn child(name: &str) -> Child<'_> {
    Child {
        id: "it1",
        session: START,
        name,
    }
}

fn from_the_start<'a>(input: &'a Path, credential: &'a Credential) -> Wanted<'a> {
    Wanted {
        input: input.to_str().unwrap(),
        session: START,
        opener: None,
        credential,
    }
}

#[tokio::test]
async fn a_program_answers_its_playlist_with_the_start_and_the_true_length() {
    let dir = kroma_testing::temp_dir("program-master");
    let input = kroma_testing::clip(dir.path());
    let engine = engine(dir.path());
    let tracks = [audio(0, "aac")];

    let resp = program(None, &tracks)
        .master(
            &engine,
            &from_the_start(&input, &Credential::new("t", Some("tok"))),
            Unmetered,
        )
        .await
        .expect("a playlist out of a file ffmpeg can read");

    assert_eq!(
        resp.headers().get(header::CONTENT_TYPE).unwrap(),
        "application/vnd.apple.mpegurl"
    );
    assert_eq!(resp.headers().get(header::CACHE_CONTROL).unwrap(), "no-store");
    assert_eq!(resp.headers().get("X-Hls-Start").unwrap(), "0.000");
    assert_eq!(resp.headers().get("X-Media-Duration").unwrap(), "8.000");
    let body = body_of(resp).await;
    assert!(body.contains("#EXT-X-TARGETDURATION"));
    assert!(body.contains("?t=tok"));
}

#[tokio::test]
async fn an_unprobed_program_takes_its_length_off_the_file_itself() {
    let dir = kroma_testing::temp_dir("program-probed");
    let input = kroma_testing::clip(dir.path());
    let engine = engine(dir.path());
    let tracks = [audio(0, "aac")];
    let mut unprobed = program(None, &tracks);
    unprobed.duration_ms = None;

    let resp = unprobed
        .master(
            &engine,
            &from_the_start(&input, &Credential::new("t", None)),
            Unmetered,
        )
        .await
        .expect("a playlist out of a file ffmpeg can read");

    let length: f64 = resp
        .headers()
        .get("X-Media-Duration")
        .expect("the length ffprobe read")
        .to_str()
        .unwrap()
        .parse()
        .unwrap();
    assert!((4.0..6.0).contains(&length), "read {length}s off a five second clip");
}

#[tokio::test]
async fn a_segment_no_session_is_producing_is_a_miss_nothing_may_cache() {
    let dir = kroma_testing::temp_dir("program-gone");
    let engine = engine(dir.path());

    let resp = file(&engine, child("seg_00000.m4s"), Unmetered).await;

    assert_eq!(resp.status(), StatusCode::NOT_FOUND);
    assert_eq!(resp.headers().get(header::CACHE_CONTROL).unwrap(), "no-store");
    assert!(body_of(resp).await.contains("session expired"));
}

#[tokio::test]
async fn a_segment_url_is_good_forever_and_a_playlist_never_is() {
    let dir = kroma_testing::temp_dir("program-file");
    let input = kroma_testing::clip(dir.path());
    let engine = engine(dir.path());
    let tracks = [audio(0, "aac")];
    program(None, &tracks)
        .master(
            &engine,
            &from_the_start(&input, &Credential::new("t", None)),
            Unmetered,
        )
        .await
        .expect("a playlist out of a file ffmpeg can read");

    let segment = file(&engine, child("init.mp4"), Unmetered).await;
    let playlist = file(&engine, child("index.m3u8"), Unmetered).await;

    assert_eq!(
        segment.headers().get(header::CACHE_CONTROL).unwrap(),
        "public, max-age=31536000, immutable"
    );
    assert_eq!(
        playlist.headers().get(header::CACHE_CONTROL).unwrap(),
        "no-store"
    );
    assert!(body_of(playlist).await.contains("#EXTM3U"));
}

#[tokio::test]
async fn the_beginning_answers_the_playlist_and_the_film_it_lists_in_one_go() {
    let dir = kroma_testing::temp_dir("program-beginning");
    let input = kroma_testing::clip(dir.path());
    let engine = engine(dir.path());
    let tracks = [audio(0, "aac")];
    let credential = Credential::new("t", Some("tok"));
    let opening = Opening {
        wanted: from_the_start(&input, &credential),
        address: "/film/parts.m3u8?t=tok",
        ahead: false,
    };
    let program = program(None, &tracks);

    let resp = program
        .beginning(&engine, &opening, Unmetered)
        .await
        .expect("a beginning out of a file ffmpeg can read");

    assert_eq!(resp.headers().get(header::CONTENT_TYPE).unwrap(), BEGINNING);
    assert_eq!(resp.headers().get(header::CACHE_CONTROL).unwrap(), "no-store");
    assert_eq!(resp.headers().get("X-Hls-Start").unwrap(), "0.000");
    assert_eq!(resp.headers().get("X-Media-Duration").unwrap(), "8.000");
    let parts = program.parts(&engine, &opening.wanted, Unmetered).await.expect("a playlist");
    let playlist = body_of(parts).await;
    let bytes = to_bytes(resp.into_body(), 1 << 24).await.expect("read the body");
    let files = unpacked(&bytes);
    let [first, init, film @ ..] = files.as_slice() else {
        panic!("a playlist and an init");
    };
    assert_eq!(first.name, "/film/parts.m3u8?t=tok");
    let begun = String::from_utf8_lossy(&first.bytes);
    assert!(begun.contains("#EXTINF:"));
    assert!(playlist.starts_with(begun.trim_end_matches("#EXT-X-ENDLIST\n")));
    assert_eq!(init.name, "init.mp4");
    assert!(film.iter().all(|part| playlist.contains(&format!("{}?t=tok", part.name))));
    assert!(film.iter().all(|part| part.seconds > 0.0 && part.bytes.starts_with(b"\0\0\0\x18styp")));
}

fn unpacked(bytes: &[u8]) -> Vec<File> {
    let (length, rest) = bytes.split_at(4);
    let length = u32::from_be_bytes(length.try_into().unwrap()) as usize;
    let (contents, mut rest) = rest.split_at(length);
    let contents: serde_json::Value = serde_json::from_slice(contents).expect("a list of files");
    let files = contents["files"].as_array().expect("files").iter().map(|file| {
        let (bytes, after) = rest.split_at(file["size"].as_u64().unwrap() as usize);
        rest = after;
        File {
            name: file["name"].as_str().unwrap().to_string(),
            seconds: file["seconds"].as_f64().unwrap(),
            bytes: bytes.to_vec(),
        }
    });
    let files = files.collect();
    assert!(rest.is_empty(), "nothing the list leaves out");
    files
}

#[test]
fn a_length_of_nothing_is_not_told() {
    let told = [None, Some(0), Some(1)].map(|length| {
        let answer = timed(Response::default(), 0.0, length);
        answer.headers().get("X-Media-Duration").cloned()
    });

    assert_eq!(told, [None, None, Some(HeaderValue::from_static("0.001"))]);
}
