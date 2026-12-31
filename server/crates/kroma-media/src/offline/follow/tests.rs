mod lanes;

use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::time::Duration;

use axum::body::Body;
use futures_util::StreamExt;

use super::super::light::Interest;
use super::super::recipe::{Recipe, Video};
use super::super::store::Job;
use super::super::{shelf, Audio, Prepared, Readiness};
use crate::ffmpeg_gate::Footprint;
use crate::{Unmetered, VideoEngine};

const WRITTEN: usize = (5 << 20) + 1234;

struct Writing {
    prepared: Prepared,
    recipe: Recipe,
    key: String,
    pass: u64,
    file: PathBuf,
    bytes: Vec<u8>,
}

impl Writing {
    fn start(dir: &Path) -> Self {
        Self::making(dir, None)
    }

    fn making(dir: &Path, light: Option<Arc<Interest>>) -> Self {
        let input = dir.join("in.mkv");
        std::fs::write(&input, b"source").unwrap();
        let prepared = Prepared::open(dir.join("offline"));
        let recipe = Recipe {
            input,
            video: Video::Copy { hevc: false },
            audio: Audio::Tracks(Vec::new()),
            subtitles: Vec::new(),
            duration_ms: None,
            footprint: Footprint::LIGHT,
            engine: VideoEngine::Ffmpeg,
        };
        let key = shelf::key(&recipe).unwrap();
        let running = Job::Running {
            duration_ms: None,
            pass: None,
            light,
        };
        super::lock(&prepared.0.jobs).insert(key.clone(), running);
        let pass = prepared.0.begin_pass(&key);
        let file = shelf::written(&prepared.0.root, &key, pass);
        std::fs::create_dir_all(file.parent().unwrap()).unwrap();
        let bytes: Vec<u8> = (0..WRITTEN).map(|i| (i % 251) as u8).collect();
        std::fs::write(&file, &bytes).unwrap();
        Self {
            prepared,
            recipe,
            key,
            pass,
            file,
            bytes,
        }
    }

    fn made(&self) {
        let finished = shelf::finished(&self.prepared.0.root, &self.key);
        shelf::keep(&self.file, &finished, self.pass).unwrap();
        self.prepared.0.finish(&self.key, Ok(()));
    }

    async fn body(&self) -> Body {
        loop {
            if let Some(follow) = self.prepared.follow(self.recipe.clone()).await {
                return follow.into_body(Unmetered);
            }
            tokio::time::sleep(Duration::from_millis(100)).await;
        }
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
async fn a_light_download_keeps_a_shorter_tail_back() {
    let dir = kroma_testing::temp_dir("offline-follow-light");
    let light = Interest::in_film(dir.path().join("in.mkv"));
    let writing = Writing::making(dir.path(), Some(light));

    let body = writing.body().await;
    let (early, failure, _) = taken_within(body, Duration::from_millis(600)).await;

    assert!(failure.is_none());
    assert_eq!(early.len(), WRITTEN - (1 << 20));
}

#[tokio::test]
async fn a_followed_download_and_its_finished_file_go_by_one_name() {
    let dir = kroma_testing::temp_dir("offline-follow-named");
    let writing = Writing::start(dir.path());

    let followed = writing.prepared.follow(writing.recipe.clone()).await;
    writing.made();
    let made = writing.prepared.ready(writing.recipe.clone()).await;

    assert_eq!(followed.unwrap().tag(), made.unwrap().tag);
}

#[tokio::test]
async fn a_follower_waits_for_as_long_as_its_pass_writes() {
    let dir = kroma_testing::temp_dir("offline-follow-ended");
    let writing = Writing::start(dir.path());
    let follow = writing.prepared.follow(writing.recipe.clone()).await;
    let follow = follow.unwrap();

    let early = tokio::time::timeout(Duration::from_millis(300), follow.ended()).await;
    writing.made();
    let late = tokio::time::timeout(Duration::from_secs(5), follow.ended()).await;

    assert!(early.is_err());
    assert!(late.is_ok());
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
