use std::path::Path;
use std::process::Command;

use kroma_media::input;
use kroma_media::offline::small::Standing;
use kroma_testing::{temp_dir, TempDir};

use super::*;
use crate::model::{NotificationEvent, NotificationSubject, Permission, VideoStream};
use crate::test_support::{seed_movie, seed_show_episode, test_state};

struct Bench {
    dir: TempDir,
    state: SharedState,
    ann: String,
}

impl Bench {
    fn new() -> Self {
        let state = test_state();
        seed_movie(&state, "dune");
        let ann = "ann@example.com";
        let ann = db::create_user(&state.db, ann, "ann", "hash", &[Permission::Playback]);
        Self {
            dir: temp_dir("small-job"),
            ann: ann.unwrap().id,
            state,
        }
    }

    fn ctx(&self) -> JobContext {
        JobContext::for_test(self.state.clone())
    }

    fn wanted(&self, id: &str) {
        small_downloads::ask(&self.state.db, id, &self.ann).unwrap();
    }

    fn still_wanted(&self) -> bool {
        small_downloads::is_wanted(&self.state.db, "dune").unwrap()
    }

    fn film(&self) -> MediaItem {
        let path = self.dir.path().join("dune.mkv");
        film_at(&path);
        MediaItem {
            abs_path: Some(path.to_string_lossy().into_owned()),
            duration_ms: Some(4_000),
            video: Some(picture(false)),
            ..self.item("dune")
        }
    }

    fn item(&self, id: &str) -> MediaItem {
        db::get_item(&self.state.db, id).unwrap().unwrap()
    }

    fn told(&self) -> Vec<(NotificationEvent, Option<String>)> {
        let conn = self.state.db.get().unwrap();
        let rows = db::notifications::list_notifications(&conn, &self.ann, 10, false).unwrap();
        rows.into_iter().map(|row| (row.event, row.link)).collect()
    }
}

fn film_at(path: &Path) {
    let status = Command::new("ffmpeg")
        .args(["-v", "error", "-nostdin", "-y"])
        .args(input::generated("testsrc=size=128x72:rate=5:duration=4"))
        .args(["-c:v", "libx264"])
        .arg(path)
        .status()
        .expect("run ffmpeg");
    assert!(status.success(), "ffmpeg could not write the fixture clip");
}

fn picture(hdr: bool) -> VideoStream {
    VideoStream {
        codec: "h264".into(),
        width: Some(128),
        height: Some(72),
        hdr,
        bit_depth: Some(8),
        ..VideoStream::default()
    }
}

#[test]
fn whoever_waited_is_told_once_their_title_is_made_smaller() {
    let bench = Bench::new();
    let film = bench.film();
    bench.wanted("dune");

    make(&bench.ctx(), &film).unwrap();

    let small = bench.state.downloads.prepared.small();
    assert_eq!(small.standing(&source_of(&film).unwrap()), Standing::Made);
    assert!(!bench.still_wanted());
    assert_eq!(
        bench.told(),
        [(
            NotificationEvent::DownloadReady,
            Some("/movies/dune".to_owned())
        )]
    );
}

#[test]
fn a_title_is_left_for_later_while_someone_browses() {
    let bench = Bench::new();
    let film = bench.film();
    bench.wanted("dune");
    bench.state.presence.seen(now_ms());

    make(&bench.ctx(), &film).unwrap();

    assert!(bench.still_wanted());
    assert!(bench.told().is_empty());
}

#[test]
fn the_encoder_goes_on_only_while_nobody_is_there_and_someone_still_waits() {
    let bench = Bench::new();
    bench.wanted("dune");
    let ctx = bench.ctx();

    let alone = called_off(&ctx, "dune");
    let unwanted = called_off(&ctx, "heat");
    bench.state.jobs.set_pipeline_paused(true);
    let held = called_off(&ctx, "dune");
    bench.state.jobs.set_pipeline_paused(false);
    bench.state.presence.seen(now_ms());
    let watched = called_off(&ctx, "dune");

    assert!(!alone);
    assert_eq!([unwanted, held, watched], [true; 3]);
}

#[test]
fn a_title_that_cannot_be_made_smaller_is_waited_for_no_longer_and_nobody_is_told() {
    let bench = Bench::new();
    let unreadable = bench.film();
    let gone_in_a_blink = MediaItem {
        duration_ms: Some(1),
        ..unreadable.clone()
    };

    for (film, bytes) in [(&gone_in_a_blink, None), (&unreadable, Some("not a film"))] {
        let _ = bytes.map(|bytes| std::fs::write(film.abs_path.as_ref().unwrap(), bytes).unwrap());
        bench.wanted("dune");

        make(&bench.ctx(), film).unwrap();

        assert!(!bench.still_wanted());
        assert!(bench.told().is_empty());
    }
}

#[test]
fn a_run_ends_once_nobody_waits_for_anything() {
    let bench = Bench::new();
    bench.wanted("dune");

    run(&bench.ctx()).unwrap();

    assert!(!bench.still_wanted());
}

#[test]
fn a_cancelled_run_leaves_everyone_waiting() {
    let bench = Bench::new();
    bench.wanted("dune");
    run(&JobContext::cancelled_for_test(bench.state.clone())).unwrap();

    assert!(bench.still_wanted());
}

#[tokio::test]
async fn asking_for_a_title_starts_the_server_on_it() {
    let bench = Bench::new();

    ask(&bench.state, "dune", &bench.ann).unwrap();

    let deadline = Instant::now() + Duration::from_secs(20);
    while bench.still_wanted() && Instant::now() < deadline {
        tokio::time::sleep(Duration::from_millis(20)).await;
    }
    assert!(!bench.still_wanted());
}

#[test]
fn a_title_in_hdr_or_that_nothing_measured_is_not_made_smaller() {
    let bench = Bench::new();
    let measured = bench.film();
    let unmeasured = bench.item("dune");
    let hdr = MediaItem {
        video: Some(picture(true)),
        ..measured.clone()
    };

    let sources = [&measured, &unmeasured, &hdr].map(|item| source_of(item).is_some());

    assert_eq!(sources, [true, false, false]);
}

#[test]
fn an_episode_is_named_by_its_show_and_number() {
    let bench = Bench::new();
    seed_show_episode(&bench.state, "dark", "e1");
    let episode = MediaItem {
        show_title: Some("Dark".to_owned()),
        ..bench.item("e1")
    };

    let titles = [&bench.item("dune"), &episode].map(ready::title_of);
    let told = ready::spec(&episode).subject;

    assert_eq!(titles, ["Title dune", "Dark S01E01"]);
    assert_eq!(told, Some(NotificationSubject::episode("e1")));
}
