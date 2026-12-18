use std::path::{Path, PathBuf};
use std::time::Duration;

use axum::body::Body;
use futures_util::StreamExt;

use super::super::recipe::{Recipe, Video};
use super::super::{shelf, Job, Prepared, Readiness};
use crate::ffmpeg_gate::Footprint;
use crate::Unmetered;

const WRITTEN: usize = (5 << 20) + 1234;

struct Writing {
    prepared: Prepared,
    recipe: Recipe,
    key: String,
    file: PathBuf,
    bytes: Vec<u8>,
}

impl Writing {
    fn start(dir: &Path) -> Self {
        let input = dir.join("in.mkv");
        std::fs::write(&input, b"source").unwrap();
        let prepared = Prepared::open(dir.join("offline"));
        let recipe = Recipe {
            input,
            video: Video::Copy { hevc: false },
            audio: Vec::new(),
            subtitles: Vec::new(),
            duration_ms: None,
            footprint: Footprint::LIGHT,
        };
        let key = shelf::key(&recipe).unwrap();
        let running = Job::Running {
            duration_ms: None,
            pass: None,
        };
        super::lock(&prepared.0.jobs).insert(key.clone(), running);
        let file = shelf::written(&prepared.0.root, &key, prepared.0.begin_pass(&key));
        std::fs::create_dir_all(file.parent().unwrap()).unwrap();
        let bytes: Vec<u8> = (0..WRITTEN).map(|i| (i % 251) as u8).collect();
        std::fs::write(&file, &bytes).unwrap();
        Self {
            prepared,
            recipe,
            key,
            file,
            bytes,
        }
    }

    fn made(&self) {
        std::fs::rename(
            &self.file,
            shelf::finished(&self.prepared.0.root, &self.key),
        )
        .unwrap();
        self.prepared.0.finish(&self.key, Ok(()));
    }

    async fn body(&self) -> Body {
        let follow = self.prepared.follow(self.recipe.clone()).await.unwrap();
        follow.into_body(Unmetered)
    }
}

async fn taken_within(body: Body, wait: Duration) -> (Vec<u8>, Option<std::io::Error>, Body) {
    let mut stream = body.into_data_stream();
    let mut taken = Vec::new();
    let mut failure = None;
    while let Ok(Some(next)) = tokio::time::timeout(wait, stream.next()).await {
        match next {
            Ok(chunk) => taken.extend_from_slice(&chunk),
            Err(error) => {
                failure = Some(std::io::Error::other(error));
                break;
            }
        }
    }
    (taken, failure, Body::from_stream(stream))
}

#[tokio::test]
async fn a_pass_s_file_is_followable_once_it_has_begun() {
    let dir = kroma_testing::temp_dir("offline-follow-standing");
    let writing = Writing::start(dir.path());

    let standing = writing.prepared.prepare(writing.recipe.clone(), 0).await;

    assert_eq!(
        standing,
        Readiness::Preparing {
            progress: None,
            follow: true
        }
    );
}

#[tokio::test]
async fn nothing_is_followed_before_a_pass_has_begun_its_file() {
    let dir = kroma_testing::temp_dir("offline-follow-unbegun");
    let writing = Writing::start(dir.path());
    std::fs::remove_file(&writing.file).unwrap();

    let follow = writing.prepared.follow(writing.recipe.clone()).await;

    assert!(follow.is_none());
}

#[tokio::test]
async fn a_followed_download_keeps_the_tail_back_until_the_file_is_made() {
    let dir = kroma_testing::temp_dir("offline-follow-made");
    let writing = Writing::start(dir.path());

    let body = writing.body().await;
    let (early, early_failure, body) = taken_within(body, Duration::from_millis(600)).await;
    writing.made();
    let (late, late_failure, _) = taken_within(body, Duration::from_secs(5)).await;

    assert!(early_failure.is_none() && late_failure.is_none());
    assert_eq!(early.len(), WRITTEN - (4 << 20));
    assert_eq!([early, late].concat(), writing.bytes);
}

#[tokio::test]
async fn a_followed_download_whose_pass_fails_ends_in_an_error() {
    let dir = kroma_testing::temp_dir("offline-follow-failed");
    let writing = Writing::start(dir.path());

    let body = writing.body().await;
    writing
        .prepared
        .0
        .finish(&writing.key, Err("ffmpeg died".to_owned()));
    let (_, failure, _) = taken_within(body, Duration::from_secs(5)).await;

    assert!(failure.is_some());
}

#[tokio::test]
async fn a_followed_download_ends_in_an_error_when_another_pass_takes_over() {
    let dir = kroma_testing::temp_dir("offline-follow-retried");
    let writing = Writing::start(dir.path());

    let body = writing.body().await;
    writing.prepared.0.begin_pass(&writing.key);
    let (_, failure, _) = taken_within(body, Duration::from_secs(5)).await;

    assert!(failure.is_some());
}
