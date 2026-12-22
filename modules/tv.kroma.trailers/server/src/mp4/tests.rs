use super::*;

use boxes::{children, need};
use fixture::{audio_fragments, video_fragments};
use kroma::testing::temp_dir;

fn table(stbl: &[u8], kind: &[u8; 4]) -> Vec<u32> {
    need(stbl, kind).unwrap().body[4..]
        .as_chunks()
        .0
        .iter()
        .map(|field| u32::from_be_bytes(*field))
        .collect()
}

fn sizes(stbl: &[u8]) -> Vec<u32> {
    let stsz = table(stbl, b"stsz");
    match stsz[0] {
        0 => stsz[2..].to_vec(),
        uniform => vec![uniform; stsz[1] as usize],
    }
}

fn samples_in(stbl: &[u8], chunk: u32) -> usize {
    let stsc = table(stbl, b"stsc");
    let (entries, _) = stsc[1..].as_chunks::<3>();
    let entry = entries.iter().rfind(|[first, ..]| *first <= chunk);
    entry.unwrap()[1] as usize
}

fn sample_bytes(file: &[u8], stbl: &[u8]) -> Vec<Vec<u8>> {
    let mut sizes = sizes(stbl).into_iter().map(|size| size as usize);
    let mut out = Vec::new();
    for (chunk, offset) in (1..).zip(&table(stbl, b"stco")[1..]) {
        let mut at = *offset as usize;
        for size in sizes.by_ref().take(samples_in(stbl, chunk)) {
            out.push(file[at..at + size].to_vec());
            at += size;
        }
    }
    out
}

fn tracks_of(file: &[u8]) -> Vec<Vec<Vec<u8>>> {
    let moov = children(file)
        .unwrap()
        .into_iter()
        .find(|c| &c.kind == b"moov")
        .unwrap();
    children(moov.body)
        .unwrap()
        .into_iter()
        .filter(|c| &c.kind == b"trak")
        .map(|trak| {
            let mdia = need(trak.body, b"mdia").unwrap();
            let minf = need(mdia.body, b"minf").unwrap();
            sample_bytes(file, need(minf.body, b"stbl").unwrap().body)
        })
        .collect()
}

fn remuxed() -> (Vec<u8>, Remuxed) {
    let dir = temp_dir("trailers-remux");
    let video = dir.path().join("video.mp4");
    let audio = dir.path().join("audio.m4a");
    let out = dir.path().join("trailer.mp4");
    std::fs::write(&video, video_fragments().bytes).unwrap();
    std::fs::write(&audio, audio_fragments().bytes).unwrap();
    let summary = remux(&video, &audio, &out).unwrap();
    (std::fs::read(&out).unwrap(), summary)
}

#[test]
fn every_sample_of_both_streams_lands_where_the_movie_header_says() {
    let (file, _) = remuxed();

    let tracks = tracks_of(&file);

    assert_eq!(
        tracks,
        vec![video_fragments().samples, audio_fragments().samples]
    );
}

#[test]
fn the_movie_header_comes_before_the_media() {
    let (file, _) = remuxed();

    let order: Vec<[u8; 4]> = children(&file).unwrap().iter().map(|c| c.kind).collect();

    assert_eq!(order, vec![*b"ftyp", *b"moov", *b"mdat"]);
}

#[test]
fn the_audio_track_gets_its_own_id() {
    let (file, _) = remuxed();

    let moov = children(&file)
        .unwrap()
        .into_iter()
        .find(|c| &c.kind == b"moov")
        .unwrap();

    let ids: Vec<u32> = children(moov.body)
        .unwrap()
        .into_iter()
        .filter(|c| &c.kind == b"trak")
        .map(|trak| {
            let tkhd = need(trak.body, b"tkhd").unwrap();
            let (_, _, mut reader) = tkhd.full().unwrap();
            reader.skip(8).unwrap();
            reader.u32().unwrap()
        })
        .collect();
    assert_eq!(ids, vec![1, 2]);
}

#[test]
fn the_summary_reports_the_picture_and_the_length() {
    let (file, summary) = remuxed();

    let reported = (
        summary.bytes,
        summary.width,
        summary.height,
        summary.duration_ms,
    );

    assert_eq!(reported, (file.len() as u64, 1920, 1080, 250));
}

fn refusal(video: Option<Vec<u8>>, audio: Option<Vec<u8>>) -> String {
    let dir = temp_dir("trailers-refused");
    let paths = ["video.mp4", "audio.m4a"].map(|name| dir.path().join(name));
    for (path, bytes) in paths.iter().zip([video, audio]) {
        if let Some(bytes) = bytes {
            std::fs::write(path, bytes).unwrap();
        }
    }
    match remux(&paths[0], &paths[1], &dir.path().join("trailer.mp4")) {
        Ok(_) => "remuxed".to_string(),
        Err(error) => error.to_string(),
    }
}

#[test]
fn a_picture_and_its_sound_must_come_in_that_order() {
    let (video, audio) = (video_fragments().bytes, audio_fragments().bytes);

    let refusals = [
        refusal(Some(video.clone()), Some(video.clone())),
        refusal(Some(audio.clone()), Some(audio.clone())),
        refusal(Some(audio), Some(video)),
    ];

    assert_eq!(refusals, ["expected one video and one audio stream"; 3]);
}

#[test]
fn a_stream_that_is_missing_or_unreadable_is_named() {
    let (video, audio) = (video_fragments().bytes, audio_fragments().bytes);

    let refusals = [
        refusal(None, Some(audio.clone())),
        refusal(Some(video), None),
        refusal(Some(vec![0; 40]), Some(audio)),
    ];

    assert_eq!(
        refusals,
        [
            "open the video stream",
            "open the audio stream",
            "read the video stream"
        ]
    );
}

#[test]
fn a_stream_cut_before_its_last_sample_ends_is_refused() {
    let (mut video, audio) = (video_fragments().bytes, audio_fragments().bytes);
    let last_box = video.len() - 45 - 8;
    video.truncate(last_box);

    let refused = refusal(Some(video), Some(audio));

    assert_eq!(refused, "an input ended inside a sample");
}
