use serde_json::json;

use super::*;

fn video_of(stream_json: &str) -> VideoStream {
    let raw: FfprobeOutput =
        serde_json::from_str(&format!(r#"{{"streams":[{stream_json}]}}"#)).unwrap();
    build_result(raw)
        .video
        .expect("the fixture describes one video stream")
}

#[test]
fn a_codec_is_named_as_clients_expect_whatever_its_case() {
    let cases = [
        ("h265", "hevc"),
        ("AVC", "h264"),
        ("av01", "av1"),
        ("vp09", "vp9"),
        ("vp08", "vp8"),
        ("E-AC-3", "eac3"),
        ("ac-3", "ac3"),
        ("dca", "dts"),
        ("mp4a", "aac"),
        ("mp3float", "mp3"),
        ("srt", "subrip"),
        ("ssa", "ass"),
        ("hdmv_pgs_subtitle", "pgs"),
        ("TrueHD", "truehd"),
    ];

    for (name, canonical) in cases {
        assert_eq!(normalize_codec(Some(name)), canonical);
    }
    assert_eq!(normalize_codec(None), "unknown");
}

#[test]
fn a_dolby_vision_record_outranks_the_transfer_and_keeps_its_profile() {
    let video = video_of(
        r#"{"codec_type":"video","codec_name":"hevc","pix_fmt":"yuv420p10le",
            "color_transfer":"smpte2084","color_primaries":"bt2020","color_space":"bt2020nc",
            "side_data_list":[{"side_data_type":"DOVI configuration record","dv_profile":5}]}"#,
    );

    assert_eq!(video.hdr_format, Some(HdrFormat::DolbyVision));
    assert_eq!(video.dolby_vision_profile, Some(5));
    assert!(video.hdr);
}

#[test]
fn pq_reads_as_hdr10_and_the_arib_transfer_as_hlg() {
    let pq = video_of(r#"{"codec_type":"video","codec_name":"hevc","color_transfer":"smpte2084"}"#);
    let hlg =
        video_of(r#"{"codec_type":"video","codec_name":"hevc","color_transfer":"arib-std-b67"}"#);

    assert_eq!(pq.hdr_format, Some(HdrFormat::Hdr10));
    assert_eq!(hlg.hdr_format, Some(HdrFormat::Hlg));
    assert!(pq.dolby_vision_profile.is_none());
}

#[test]
fn ten_bit_bt2020_with_no_transfer_stated_still_reads_as_hdr10() {
    let video = video_of(
        r#"{"codec_type":"video","codec_name":"hevc","pix_fmt":"yuv420p10le",
            "color_primaries":"bt2020"}"#,
    );

    assert_eq!(video.hdr_format, Some(HdrFormat::Hdr10));
    assert_eq!(video.bit_depth, Some(10));
}

#[test]
fn neither_ten_bits_nor_bt2020_reads_as_hdr_alone() {
    let ten_bit = video_of(
        r#"{"codec_type":"video","codec_name":"hevc","pix_fmt":"yuv420p10le","color_primaries":"bt709"}"#,
    );
    let wide = video_of(
        r#"{"codec_type":"video","codec_name":"hevc","pix_fmt":"yuv420p","color_primaries":"bt2020"}"#,
    );

    assert_eq!((ten_bit.hdr_format, wide.hdr_format), (None, None));
}

#[test]
fn an_sdr_stream_names_no_variant_and_its_colour_still_travels() {
    let video = video_of(
        r#"{"codec_type":"video","codec_name":"h264","pix_fmt":"yuv420p",
            "color_transfer":"bt709","color_primaries":"bt709","color_space":"bt709"}"#,
    );

    assert!(video.hdr_format.is_none());
    assert!(!video.hdr);
    let color = video
        .color
        .expect("bt709 is colour metadata like any other");
    assert_eq!(color.primaries.as_deref(), Some("bt709"));
    assert_eq!(color.transfer.as_deref(), Some("bt709"));
    assert_eq!(color.matrix.as_deref(), Some("bt709"));
}

#[test]
fn a_stream_that_states_no_colour_at_all_carries_none() {
    let video = video_of(r#"{"codec_type":"video","codec_name":"h264"}"#);

    assert!(video.color.is_none());
    assert!(video.hdr_format.is_none());
}

#[test]
fn a_subtitle_track_keeps_its_title_and_forced_flag() {
    let raw: FfprobeOutput = serde_json::from_str(
        r#"{"streams":[
            {"codec_type":"subtitle","codec_name":"subrip",
             "tags":{"language":"fre","title":"Forcés"},"disposition":{"default":0,"forced":1}},
            {"codec_type":"subtitle","codec_name":"subrip","tags":{"language":"fre"}}]}"#,
    )
    .unwrap();

    let subs = build_result(raw).subtitles;

    assert_eq!(subs[0].title.as_deref(), Some("Forcés"));
    assert!(subs[0].forced);
    assert!(subs[1].title.is_none());
    assert!(!subs[1].forced);
}

fn result_of(json: &str) -> ProbeResult {
    build_result(serde_json::from_str(json).unwrap())
}

#[test]
fn a_pixel_format_says_how_deep_its_samples_are() {
    let depths = [
        ("yuv420p", Some(8)),
        ("nv12", Some(8)),
        ("yuv420p10le", Some(10)),
        ("p010le", Some(10)),
        ("gray10be", Some(10)),
        ("yuv444p12le", Some(12)),
        ("gray12be", Some(12)),
        ("", None),
    ];

    for (name, depth) in depths {
        assert_eq!(pixel_format_bit_depth(Some(name)), depth, "{name}");
    }
    assert_eq!(pixel_format_bit_depth(None), None);
}

#[test]
fn the_depth_a_stream_states_outranks_the_one_its_pixel_format_implies() {
    let video = video_of(
        r#"{"codec_type":"video","codec_name":"hevc","pix_fmt":"yuv420p",
            "bits_per_raw_sample":"10"}"#,
    );

    assert_eq!(video.bit_depth, Some(10));
}

#[test]
fn the_length_of_a_file_is_kept_to_the_millisecond() {
    let known = result_of(r#"{"format":{"duration":"61.2345"}}"#);
    let odd = result_of(r#"{"format":{"duration":"N/A"}}"#);
    let silent = result_of("{}");

    assert_eq!(known.duration_ms, Some(61_234));
    assert_eq!(odd.duration_ms, None);
    assert_eq!(silent.duration_ms, None);
}

#[test]
fn audio_tracks_are_numbered_among_themselves_and_the_first_one_leads() {
    let result = result_of(
        r#"{"streams":[
            {"codec_type":"video","codec_name":"h264"},
            {"codec_type":"audio","codec_name":"eac3","channels":6,
             "tags":{"language":"fre","title":"VFF"},"disposition":{"default":1}},
            {"codec_type":"subtitle","codec_name":"subrip"},
            {"codec_type":"audio","codec_name":"aac","channels":2,
             "tags":{"language":"und","title":" "}}]}"#,
    );

    let [first, second] = &result.audio_tracks[..] else {
        panic!("two audio tracks");
    };
    assert_eq!((first.index, second.index), (0, 1));
    assert_eq!(first.codec, "eac3");
    assert_eq!(first.language.as_deref(), Some("fre"));
    assert!(first.default);
    assert_eq!(second.channels, Some(2));
    assert_eq!((&second.language, &second.title), (&None, &None));
    assert!(!second.default);
    assert_eq!(result.audio.map(|track| track.codec), Some("eac3".into()));
}

#[test]
fn a_cover_ahead_of_the_film_is_not_taken_for_its_picture() {
    let result = result_of(
        r#"{"streams":[
            {"codec_type":"video","codec_name":"mjpeg","width":600,"height":900},
            {"codec_type":"video","codec_name":"hevc","width":3840,"height":2160}]}"#,
    );

    assert_eq!(result.video.map(|video| video.codec), Some("hevc".into()));
}

#[test]
fn a_film_shot_in_mjpeg_is_still_a_film() {
    let frame = |width, height| {
        let stream = json!({ "codec_type": "video", "codec_name": "mjpeg", "width": width, "height": height });
        let video = result_of(&json!({ "streams": [stream] }).to_string()).video?;
        Some((video.width?, video.height?))
    };

    assert_eq!(frame(1920, 1080), Some((1920, 1080)));
    assert_eq!(frame(1001, 1000), Some((1001, 1000)));
    assert_eq!(frame(1000, 1001), Some((1000, 1001)));
    assert_eq!(frame(1000, 1000), None);
}

#[test]
fn a_chapter_keeps_its_title_and_its_place_and_an_empty_one_is_dropped() {
    let result = result_of(
        r#"{"chapters":[
            {"start_time":"0.000","end_time":"90.500","tags":{"title":"Opening"}},
            {"start_time":"90.500","end_time":"200.000","tags":{"title":" "}},
            {"start_time":"200.000","end_time":"200.000"},
            {"start_time":"odd","end_time":"300.000"},
            {"start_time":"300.000"}]}"#,
    );

    let chapters: Vec<_> = result
        .chapters
        .iter()
        .map(|chapter| (chapter.start_ms, chapter.end_ms, chapter.title.as_deref()))
        .collect();
    assert_eq!(
        chapters,
        [(0, 90_500, Some("Opening")), (90_500, 200_000, None)]
    );
}
