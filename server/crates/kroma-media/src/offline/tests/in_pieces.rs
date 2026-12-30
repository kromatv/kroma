use std::process::Command;

use super::light::{light, light_on_a_chip, light_on_the_cpu};
use super::*;
use crate::ffmpeg_run::{Broken, Cancel};
use crate::hls::Light;
use crate::offline::light::{Work, cut};

const SECONDS: u64 = 20;

/// A film that can be begun once a second, some of whose pictures are shown before
/// the one they come after, with a sound and a line of subtitles.
fn film(dir: &Path) -> PathBuf {
    let made = ["-c:v", "libx264", "-bf", "3", "-g", "25", "-flags", "-cgop"];
    let beside = ["-c:a", "ac3", "-map", "2", "-c:s", "srt"];
    sent::film(dir, "film.mkv", &[&made[..], &beside].concat())
}

fn told(file: &Path, asked: [&str; 2]) -> Vec<String> {
    let out = Command::new("ffprobe")
        .args(["-v", "error", "-select_streams", asked[0]])
        .args(["-show_entries", asked[1], "-of", "csv=p=0"])
        .args(input::file(file))
        .output()
        .expect("run ffprobe");
    let lines = String::from_utf8_lossy(&out.stdout).into_owned();
    lines.lines().map(|line| line.trim_end_matches(',').to_owned()).collect()
}

fn shown(file: &Path, only: &str) -> Vec<i64> {
    let mut times: Vec<i64> = told(file, ["v:0", "packet=pts_time,flags"])
        .iter()
        .filter_map(|line| line.split_once(','))
        .filter(|(_, flags)| flags.contains(only))
        .map(|(time, _)| (time.parse::<f64>().unwrap() * 1000.0).round() as i64)
        .collect();
    times.sort_unstable();
    times
}

fn of(source: &Path) -> Recipe {
    Recipe {
        duration_ms: Some(SECONDS * 1000),
        subtitles: vec![own(0)],
        ..light(source)
    }
}

#[tokio::test]
async fn a_film_made_light_in_pieces_has_each_of_its_pictures_once_in_step_with_the_rest() {
    let dir = kroma_testing::temp_dir("offline-in-pieces");
    let source = film(dir.path());
    let prepared = Prepared::open(dir.path().join("offline"));

    let made = file_of(&prepared, &of(&source)).await;

    let begins = shown(&made, "K");
    assert!(begins.contains(&8_000), "{begins:?}");
    assert_eq!(shown(&made, ""), shown(&source, ""));
    let lines = told(&made, ["s:0", "packet=pts_time"]);
    assert_eq!(lines, ["0.000000", "2.000000", "3.500000"]);
    let sound = |file| told(file, ["a:0", "stream=start_time"])[0].parse::<f64>().unwrap();
    assert!((sound(&made) - sound(&source)).abs() < 0.03);
    let left = shelf::work(&prepared.0.root, &shelf::key(&of(&source)).unwrap());
    assert!(!left.exists());
}

#[tokio::test]
async fn a_film_whose_pieces_cannot_be_kept_is_made_light_in_one_go() {
    let dir = kroma_testing::temp_dir("offline-in-pieces-refused");
    let source = film(dir.path());
    let prepared = Prepared::open(dir.path().join("offline"));
    let work = shelf::work(&prepared.0.root, &shelf::key(&of(&source)).unwrap());
    std::fs::create_dir_all(work.join("00001.piece")).unwrap();

    let made = file_of(&prepared, &of(&source)).await;

    assert!(!shown(&made, "K").contains(&8_000));
    assert_eq!(shown(&made, "").len(), shown(&source, "").len());
}

fn ended(light: &Light, joiner: Command, gone: Cancel) -> Result<Duration, Broken> {
    let dir = kroma_testing::temp_dir("offline-in-pieces-ended");
    let film = film(dir.path());
    let work = Work {
        film: &film,
        light,
        pieces: &cut(&film).unwrap(),
        folder: dir.path(),
        need: Footprint::LIGHT,
    };
    work.done_by((joiner, None), gone)
}

#[test]
fn a_film_made_in_pieces_ends_once_it_is_given_up_or_its_pieces_cannot_be_joined() {
    let begun = Instant::now();

    let light = light_on_the_cpu();
    let given_up = ended(&light, Command::new("cat"), &|| true);
    let not_joined = ended(&light, Command::new("false"), &|| false);

    assert_eq!(given_up, Err(Broken::Cancelled));
    assert_eq!(not_joined, Err(Broken::Failed("exit 1".to_owned())));
    assert!(begun.elapsed() < Duration::from_secs(20));
}

#[test]
fn a_chip_that_makes_no_piece_in_any_way_breaks_the_work_off() {
    let ended = ended(&light_on_a_chip(), Command::new("false"), &|| false);

    assert!(matches!(ended, Err(Broken::Failed(_))), "{ended:?}");
}

#[test]
fn a_film_too_short_or_that_cannot_be_read_is_not_cut() {
    let dir = kroma_testing::temp_dir("offline-in-pieces-short");

    assert_eq!(cut(&clip(dir.path())), None);
    assert_eq!(cut(&dir.path().join("none.mkv")), None);
}
