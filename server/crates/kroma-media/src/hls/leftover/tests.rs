use std::io::{BufRead, BufReader};
use std::path::Path;
use std::process::Stdio;
use std::time::Duration;

use kroma_testing::{alone, film, is_paused, temp_dir};

use super::super::{Asked, AudioMode, HlsEngine, StreamMode, VideoMode};
use super::*;
use crate::VideoEngine;

const HLS: &str = "./hls";

struct Left {
    at_rest: u32,
    at_work: u32,
}

async fn remux(engine: &HlsEngine, film: &Path, item_id: &str) -> u32 {
    let asked = Asked {
        item_id,
        input: film.to_str().expect("a path"),
        opener: None,
        audio: 0,
        mode: StreamMode::new(VideoMode::Copy, AudioMode::Copy),
        anchor: 0,
        source: None,
        engine: VideoEngine::Ffmpeg,
        speech: None,
    };
    engine.master(asked).await.expect("a playlist");
    let live = engine.live().await;
    let remux = live.iter().find(|remux| remux.item_id == item_id);
    remux.and_then(|remux| remux.pid).expect("a running remux")
}

#[tokio::main(flavor = "current_thread")]
async fn serve_until_killed() {
    let engine = HlsEngine::new(HLS.into(), 2, 0);
    let film = Path::new("film.mp4");
    let at_rest = remux(&engine, film, "left").await;
    let at_work = remux(&engine, film, "played").await;
    engine.rest("left").await;
    assert!(soon(|| every_thread_is_paused(at_rest)));
    println!("\nremuxes {at_rest} {at_work}");
    std::future::pending().await
}

fn left_by_a_killed_server(test: &str, data: &Path) -> Option<Left> {
    let Some(mut server) = alone(&format!("hls::leftover::tests::{test}")) else {
        serve_until_killed();
        return None;
    };
    film(data);
    let mut server = server
        .current_dir(data)
        .stdout(Stdio::piped())
        .spawn()
        .expect("a server");
    let said = BufReader::new(server.stdout.take().expect("what it says"));
    let pids = said.lines().find_map(|line| {
        let line = line.expect("a line");
        let (at_rest, at_work) = line.strip_prefix("remuxes ")?.split_once(' ')?;
        Some(Left {
            at_rest: at_rest.parse().ok()?,
            at_work: at_work.parse().ok()?,
        })
    });
    server.kill().expect("a killed server");
    server.wait().expect("an ended server");
    Some(pids.expect("two remuxes"))
}

fn soon(holds: impl Fn() -> bool) -> bool {
    (0..50).any(|_| {
        std::thread::sleep(Duration::from_millis(100));
        holds()
    })
}

fn is_alive(pid: u32) -> bool {
    fs::read_to_string(format!("/proc/{pid}/stat")).is_ok_and(|stat| !stat.contains(") Z "))
}

fn ends(pid: u32) -> bool {
    soon(|| !is_alive(pid))
}

fn every_thread_is_paused(pid: u32) -> bool {
    let mut threads = fs::read_dir(format!("/proc/{pid}/task")).expect("its threads");
    threads.all(|thread| {
        let stat = thread.expect("a thread").path().join("stat");
        fs::read_to_string(stat).is_ok_and(|stat| stat.contains(") T "))
    })
}

#[test]
fn a_killed_server_leaves_no_remux_paused_and_the_next_one_ends_what_is_left() {
    let data = temp_dir("hls-leftover");
    let test = "a_killed_server_leaves_no_remux_paused_and_the_next_one_ends_what_is_left";
    let Some(left) = left_by_a_killed_server(test, data.path()) else {
        return;
    };

    assert!(ends(left.at_rest));
    assert!(process::pause(left.at_work));
    end_those_in(&data.path().join("other"));
    assert!(soon(|| is_paused(left.at_work)));
    let reactor = tokio::runtime::Runtime::new().expect("a reactor");
    let _entered = reactor.enter();
    HlsEngine::new(data.path().join(HLS), 2, 0).spawn_reaper();

    assert!(ends(left.at_work));
}

#[tokio::test]
async fn a_remux_this_server_started_goes_on() {
    let data = temp_dir("hls-not-a-leftover");
    let film = film(data.path());
    let engine = HlsEngine::new(data.path().join("hls"), 2, 0);
    let mine = remux(&engine, &film, "played").await;

    end_those_in(&engine.sessions.root);

    assert!(is_alive(mine));
}
