use std::io::Cursor;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Arc;

use super::*;
use crate::Unmetered;

mod made;

#[derive(Clone, Default)]
struct Delivered(Arc<AtomicU64>);

impl Delivered {
    fn read(&self) -> u64 {
        self.0.load(Ordering::Relaxed)
    }
}

impl ByteMeter for Delivered {
    fn add(&self, bytes: u64) {
        self.0.fetch_add(bytes, Ordering::Relaxed);
    }
}

async fn served(range: Option<&'static str>) -> (StatusCode, HeaderMap, Vec<u8>) {
    let mut headers = HeaderMap::new();
    if let Some(range) = range {
        headers.insert(header::RANGE, HeaderValue::from_static(range));
    }
    let reader = Cursor::new(b"0123456789".to_vec());
    answered(stream_reader(reader, 10, "video/mp4", &headers, Unmetered).await).await
}

async fn answered(response: Response) -> (StatusCode, HeaderMap, Vec<u8>) {
    let (parts, body) = response.into_parts();
    let body = axum::body::to_bytes(body, usize::MAX).await.unwrap();
    (parts.status, parts.headers, body.to_vec())
}

#[tokio::test]
async fn counts_a_chunk_as_it_is_read_and_nothing_beyond_it() {
    let delivered = Delivered::default();
    let mut reader = CountingReader::new(Cursor::new(vec![0u8; 8_192]), delivered.clone());
    let mut taken = [0u8; 1_024];

    reader.read_exact(&mut taken).await.unwrap();

    assert_eq!(delivered.read(), 1_024);
}

#[tokio::test]
async fn what_an_earlier_read_left_in_the_buffer_is_counted_once() {
    let delivered = Delivered::default();
    let in_two_reads = Cursor::new(b"ab").chain(Cursor::new(b"cde"));
    let mut taken = [0u8; 5];

    CountingReader::new(in_two_reads, delivered.clone())
        .read_exact(&mut taken)
        .await
        .unwrap();

    assert_eq!(&taken, b"abcde");
    assert_eq!(delivered.read(), 5);
}

#[tokio::test]
async fn a_body_read_to_the_end_counts_every_byte() {
    let delivered = Delivered::default();
    let body = metered_body(Cursor::new(vec![0u8; 40_000]), delivered.clone());

    let read = axum::body::to_bytes(body, usize::MAX).await.unwrap();

    assert_eq!(read.len(), 40_000);
    assert_eq!(delivered.read(), 40_000);
}

#[tokio::test]
async fn a_body_dropped_unread_counts_nothing() {
    let delivered = Delivered::default();
    let body = metered_body(Cursor::new(vec![0u8; 40_000]), delivered.clone());

    drop(body);

    assert_eq!(delivered.read(), 0);
}

#[tokio::test]
async fn a_range_is_answered_with_exactly_the_bytes_it_names() {
    let asked = [
        ("bytes=2-5", "bytes 2-5/10", "2345"),
        ("bytes=7-", "bytes 7-9/10", "789"),
        ("bytes=-3", "bytes 7-9/10", "789"),
        ("bytes=4-99", "bytes 4-9/10", "456789"),
    ];

    let mut answered = Vec::new();
    for (range, ..) in asked {
        answered.push(served(Some(range)).await);
    }

    for ((status, headers, body), (_, content_range, bytes)) in answered.into_iter().zip(asked) {
        assert_eq!(status, StatusCode::PARTIAL_CONTENT);
        assert_eq!(headers[header::CONTENT_RANGE], content_range);
        assert_eq!(body, bytes.as_bytes());
    }
}

#[tokio::test]
async fn a_request_without_a_range_is_answered_with_the_whole_body() {
    let (status, headers, body) = served(None).await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(headers[header::CONTENT_LENGTH], "10");
    assert_eq!(headers[header::ACCEPT_RANGES], "bytes");
    assert_eq!(headers[header::CONTENT_TYPE], "video/mp4");
    assert_eq!(body, b"0123456789");
}

#[tokio::test]
async fn a_range_starting_past_the_end_is_not_satisfiable() {
    let (status, headers, _) = served(Some("bytes=10-20")).await;

    assert_eq!(status, StatusCode::RANGE_NOT_SATISFIABLE);
    assert_eq!(headers[header::CONTENT_RANGE], "bytes */10");
}

#[tokio::test]
async fn a_refused_range_of_a_file_carries_no_validators() {
    let file = scratch_file();

    let (status, headers, _) = served_file(file.path(), &[(header::RANGE, "bytes=10-")]).await;

    assert_eq!(status, StatusCode::RANGE_NOT_SATISFIABLE);
    assert!(!headers.contains_key(header::ETAG));
}

#[tokio::test]
async fn a_range_of_something_that_cannot_seek_is_an_error_not_the_wrong_bytes() {
    let (pipe, _writer) = std::io::pipe().unwrap();
    let pipe = File::from_std(std::os::fd::OwnedFd::from(pipe).into());
    let range = HeaderMap::from_iter([(header::RANGE, HeaderValue::from_static("bytes=2-3"))]);

    let response = stream_reader(pipe, 10, "video/mp4", &range, Unmetered).await;

    assert_eq!(response.status(), StatusCode::INTERNAL_SERVER_ERROR);
}

fn scratch_file() -> tempfile::NamedTempFile {
    let file = tempfile::Builder::new().suffix(".mkv").tempfile().unwrap();
    std::fs::write(file.path(), b"0123456789").unwrap();
    file
}

async fn served_file(
    path: &Path,
    asked: &[(header::HeaderName, &str)],
) -> (StatusCode, HeaderMap, Vec<u8>) {
    let mut headers = HeaderMap::new();
    for (name, value) in asked {
        headers.insert(name, HeaderValue::from_str(value).unwrap());
    }
    answered(stream_file(path, &headers, Unmetered).await).await
}

#[tokio::test]
async fn a_file_is_answered_with_a_strong_etag_and_its_modification_date() {
    let file = scratch_file();

    let (status, headers, _) = served_file(file.path(), &[]).await;

    assert_eq!(status, StatusCode::OK);
    let etag = headers[header::ETAG].to_str().unwrap();
    assert!(etag.starts_with("\"a-") && etag.ends_with('"'), "{etag}");
    let date = headers[header::LAST_MODIFIED].to_str().unwrap();
    assert!(date.ends_with(" GMT") && date.len() == 29, "{date}");
}

#[tokio::test]
async fn a_range_resumes_when_if_range_still_names_the_file() {
    let file = scratch_file();
    let (_, first, _) = served_file(file.path(), &[]).await;
    let etag = first[header::ETAG].to_str().unwrap().to_owned();
    let date = first[header::LAST_MODIFIED].to_str().unwrap().to_owned();

    let by_tag = served_file(
        file.path(),
        &[(header::RANGE, "bytes=4-"), (header::IF_RANGE, &etag)],
    )
    .await;
    let by_date = served_file(
        file.path(),
        &[(header::RANGE, "bytes=4-"), (header::IF_RANGE, &date)],
    )
    .await;

    for (status, headers, body) in [by_tag, by_date] {
        assert_eq!(status, StatusCode::PARTIAL_CONTENT);
        assert_eq!(headers[header::CONTENT_RANGE], "bytes 4-9/10");
        assert_eq!(body, b"456789");
    }
}

#[tokio::test]
async fn a_range_whose_if_range_names_another_version_gets_the_whole_file() {
    let file = scratch_file();

    let (status, headers, body) = served_file(
        file.path(),
        &[(header::RANGE, "bytes=4-"), (header::IF_RANGE, "\"stale\"")],
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(headers[header::CONTENT_LENGTH], "10");
    assert!(headers.contains_key(header::ETAG));
    assert_eq!(body, b"0123456789");
}

#[tokio::test]
async fn bytes_made_from_a_file_are_answered_in_ranges_under_its_type_and_its_etag() {
    let file = scratch_file();
    let (_, of_the_file, _) = served_file(file.path(), &[]).await;
    let asked = HeaderMap::from_iter([(header::RANGE, HeaderValue::from_static("bytes=2-4"))]);

    let made = stream_made_from((file.path(), b"abcdefgh".to_vec()), &asked, Unmetered).await;
    let (status, headers, body) = answered(made).await;

    assert_eq!(
        (status, body),
        (StatusCode::PARTIAL_CONTENT, b"cde".to_vec())
    );
    assert_eq!(headers[header::CONTENT_RANGE], "bytes 2-4/8");
    for same in [header::CONTENT_TYPE, header::ETAG, header::LAST_MODIFIED] {
        assert_eq!(headers[&same], of_the_file[&same]);
    }
}

#[tokio::test]
async fn a_missing_file_carries_no_validators() {
    let headers = HeaderMap::new();

    let response = stream_file(
        Path::new("/nonexistent/kroma/file.mkv"),
        &headers,
        Unmetered,
    )
    .await;

    assert_eq!(response.status(), StatusCode::NOT_FOUND);
    assert!(!response.headers().contains_key(header::ETAG));
}

#[test]
fn a_file_is_named_after_its_extension_whatever_its_case() {
    let named = [
        ("film.mp4", "video/mp4"),
        ("film.M4V", "video/mp4"),
        ("film.mkv", "video/x-matroska"),
        ("film.webm", "video/webm"),
        ("film.MOV", "video/quicktime"),
        ("film.avi", "video/x-msvideo"),
        ("film.ts", "video/mp2t"),
        ("song.mp3", "audio/mpeg"),
        ("song.m4a", "audio/mp4"),
        ("song.ogg", "audio/ogg"),
        ("song.oga", "audio/ogg"),
        ("song.flac", "application/octet-stream"),
        ("mkv", "application/octet-stream"),
    ];

    for (name, content_type) in named {
        assert_eq!(content_type_for(Path::new(name)), content_type, "{name}");
    }
}

#[tokio::test]
async fn a_file_sent_under_a_name_of_its_own_resumes_under_it() {
    let file = scratch_file();
    let asked = HeaderMap::from_iter([
        (header::RANGE, HeaderValue::from_static("bytes=4-")),
        (header::IF_RANGE, HeaderValue::from_static("\"film-1\"")),
    ]);

    let same = stream_tagged_file((file.path(), "film-1"), &asked, Unmetered).await;
    let other = stream_tagged_file((file.path(), "film-2"), &asked, Unmetered).await;

    assert_eq!(same.status(), StatusCode::PARTIAL_CONTENT);
    assert_eq!(same.headers()[header::ETAG], "\"film-1\"");
    assert_eq!(other.status(), StatusCode::OK);
}

#[test]
fn a_transfer_goes_on_only_when_it_asks_for_a_range_of_what_it_was_sent() {
    let range = (header::RANGE, HeaderValue::from_static("bytes=4-"));
    let held = |tag| (header::IF_RANGE, HeaderValue::from_static(tag));

    let same = HeaderMap::from_iter([range.clone(), held("\"film-1\"")]);
    let other = HeaderMap::from_iter([range.clone(), held("\"film-2\"")]);
    let unnamed = HeaderMap::from_iter([range]);
    let whole = HeaderMap::from_iter([held("\"film-1\"")]);

    let resumed = [same, other, unnamed, whole].map(|headers| resumes(&headers, "film-1"));
    assert_eq!(resumed, [true, false, false, false]);
}

#[test]
fn an_answer_named_before_its_length_is_known_says_it_can_be_resumed() {
    let mut headers = HeaderMap::new();

    stamp_resumable(&mut headers, "film-1");

    assert_eq!(headers[header::ETAG], "\"film-1\"");
    assert_eq!(headers[header::ACCEPT_RANGES], "bytes");
}
