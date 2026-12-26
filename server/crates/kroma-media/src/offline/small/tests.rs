use std::fmt::Display;
use std::time::SystemTime;

use kroma_testing::{temp_dir, TempDir};

use super::super::{Prepared, Readiness, Recipe, Subtitle, Video};
use super::*;
use crate::input;

mod offers;

const RATE: u64 = 5;

struct Bench {
    dir: TempDir,
    store: Prepared,
}

impl Bench {
    fn new() -> Self {
        let dir = temp_dir("small");
        let store = Prepared::open(dir.path().join("offline"));
        Self { dir, store }
    }

    fn small(&self) -> Small {
        self.store.small()
    }

    fn root(&self) -> PathBuf {
        self.dir.path().join("offline")
    }

    fn film(&self, seconds: u64) -> Source {
        self.film_whose_picture_ends(seconds, seconds)
    }

    fn film_whose_picture_ends(&self, pictures: impl Display, seconds: u64) -> Source {
        let path = self.dir.path().join("film.mkv");
        ffmpeg(
            Command::new("ffmpeg")
                .args(["-v", "error", "-nostdin", "-y"])
                .args(input::generated(&format!(
                    "testsrc=size=128x72:rate={RATE}:duration={pictures}"
                )))
                .args(input::generated(&format!(
                    "sine=frequency=440:duration={seconds}"
                )))
                .args(["-c:v", "libx264", "-g", "50", "-c:a", "aac"])
                .args(["-output_ts_offset", "5"])
                .arg(&path),
        );
        source(path, seconds)
    }

    fn pieces(&self, film: &Source) -> PathBuf {
        Place::of(&self.root(), &film.input).unwrap().pieces
    }
}

fn source(input: PathBuf, seconds: u64) -> Source {
    Source {
        input,
        duration: Duration::from_secs(seconds),
        video: None,
    }
}

fn hours(film: &Source, hours: u64) -> Source {
    Source {
        duration: Duration::from_secs(hours * 3600),
        ..film.clone()
    }
}

fn ffmpeg(cmd: &mut Command) {
    assert!(
        cmd.status().expect("run ffmpeg").success(),
        "ffmpeg failed: {cmd:?}"
    );
}

fn probed(file: &Path, stream: &str, entries: &str) -> Vec<String> {
    let out = Command::new("ffprobe")
        .args(["-v", "error", "-select_streams", stream])
        .args(["-show_entries", entries, "-of", "csv=p=0"])
        .args(input::file(file))
        .output()
        .expect("run ffprobe");
    String::from_utf8_lossy(&out.stdout)
        .lines()
        .map(|line| line.trim_end_matches(',').to_owned())
        .collect()
}

fn seconds(file: &Path, stream: &str) -> Vec<f64> {
    probed(file, stream, "packet=pts_time")
        .iter()
        .map(|time| time.parse().unwrap())
        .collect()
}

fn times_after_the_sound_starts(file: &Path) -> Vec<i64> {
    let sound = seconds(file, "a:0")[0];
    let mut times: Vec<i64> = seconds(file, "v:0")
        .iter()
        .map(|time| ((time - sound) * 1000.0).round() as i64)
        .collect();
    times.sort_unstable();
    times
}

fn never() -> bool {
    false
}

fn small_recipe(bench: &Bench, film: &Source) -> Recipe {
    Recipe {
        input: film.input.clone(),
        video: Video::Small(bench.small().picture(&film.input).unwrap()),
        audio: vec!["-map".into(), "0:a:0".into(), "-c:a".into(), "copy".into()],
        subtitles: Vec::new(),
        duration_ms: None,
        footprint: Footprint::LIGHT,
    }
}

async fn downloaded(bench: &Bench, recipe: &Recipe) -> PathBuf {
    loop {
        match bench.store.prepare(recipe.clone(), 0).await {
            Readiness::Ready { path, .. } => return path,
            Readiness::StreamOnly => panic!("the download could not be made"),
            Readiness::Preparing { .. } => tokio::time::sleep(Duration::from_millis(50)).await,
        }
    }
}

#[tokio::test]
async fn a_film_made_small_keeps_every_frame_where_its_sound_has_it() {
    let bench = Bench::new();
    let film = bench.film(130);

    let outcome = bench.small().make(&film, 0, &never);
    let download = downloaded(&bench, &small_recipe(&bench, &film)).await;

    let codecs = probed(&download, "v:0", "stream=codec_name");
    assert_eq!(outcome, Outcome::Made);
    assert_eq!(codecs, ["av1"]);
    assert_eq!(
        times_after_the_sound_starts(&download)[1..],
        times_after_the_sound_starts(&film.input)[1..]
    );
}

#[test]
fn a_small_picture_comes_after_the_subtitles_beside_the_film() {
    let beside = Subtitle::File {
        path: "fr.vtt".into(),
        language: None,
    };
    let recipe = Recipe {
        input: "film.mkv".into(),
        video: Video::Small("key.picture".into()),
        audio: Vec::new(),
        subtitles: vec![Subtitle::Stream(0), beside],
        duration_ms: None,
        footprint: Footprint::LIGHT,
    };

    let args = recipe.args();

    let line = args.join(" ".as_ref()).into_string().unwrap();
    let (inputs, outputs) = line.split_once(" -map ").unwrap();
    let picture = input::file("key.picture").join(" ".as_ref()).into_string().unwrap();
    assert!(inputs.ends_with(&format!("-seek_timestamp 1 {picture}")));
    assert!(outputs.starts_with("2:v:0 -c:v copy -map 0:s:0? -map 1:s:0 -c:s mov_text"));
}

#[test]
fn a_piece_is_cut_on_the_films_own_clock_and_open_at_both_ends() {
    let film = source("film.mkv".into(), 200);

    let [first, second, last] = [0, 1, 2].map(|index| {
        let args = Piece::of(&film, 5.5, index).args(&film, LADDER[0]);
        args.join(" ".as_ref()).into_string().unwrap()
    });

    assert!(!first.contains("-ss ") && first.contains("-vf trim=end=65.5,scale"));
    assert!(second.contains("-copyts -noaccurate_seek -seek_timestamp 1 -ss 65.5 "));
    assert!(second.contains("-vf trim=start=65.5:end=125.5,scale"));
    assert!(last.contains("-ss 125.5 ") && last.contains("-vf trim=start=125.5,scale"));
}

#[test]
fn only_the_last_piece_is_longer_than_a_minute() {
    let film = source("film.mkv".into(), 200);

    let lengths = [0, 1, 2].map(|index| Piece::of(&film, 0.0, index).length(&film).as_secs());

    assert_eq!(lengths, [60, 60, 80]);
}

#[test]
fn a_film_whose_sound_outlasts_its_picture_by_minutes_is_made_all_the_same() {
    let bench = Bench::new();
    let film = bench.film_whose_picture_ends(65, 200);

    let outcome = bench.small().make(&film, 0, &never);

    let picture = bench.small().picture(&film.input).unwrap();
    assert_eq!(outcome, Outcome::Made);
    assert_eq!(seconds(&picture, "v:0").len() as u64, 65 * RATE);
}

#[test]
fn a_film_whose_picture_ends_before_its_middle_is_measured_on_its_start() {
    let bench = Bench::new();
    let film = bench.film_whose_picture_ends(10, 185);

    let outcome = bench.small().make(&film, 0, &never);

    let picture = bench.small().picture(&film.input).unwrap();
    assert_eq!(outcome, Outcome::Made);
    assert_eq!(seconds(&picture, "v:0").len() as u64, 10 * RATE);
}

#[test]
fn the_pieces_go_once_the_picture_is_whole() {
    let bench = Bench::new();
    let film = bench.film(10);

    let outcome = bench.small().make(&film, 0, &never);

    assert_eq!(outcome, Outcome::Made);
    assert_eq!(bench.small().standing(&film), Standing::Made);
    assert_eq!(bench.small().make(&film, 0, &|| true), Outcome::Made);
    assert!(!bench.pieces(&film).exists());
}

#[test]
fn a_run_called_off_goes_on_later_from_the_pieces_it_kept() {
    let bench = Bench::new();
    let film = bench.film(185);
    let small = bench.small();
    let one_is_made = || piece::made(&bench.pieces(&film)) >= 1;

    let first = small.make(&film, 0, &one_is_made);
    let halfway = small.standing(&film);
    let second = small.make(&film, 0, &never);

    let a_third = Some(1.0 / 3.0);
    assert_eq!(first, Outcome::Stopped);
    assert_eq!(halfway, Standing::Unmade { progress: a_third });
    assert_eq!([halfway.share(), Standing::Refused.share()], [1.0 / 3.0, 0.0]);
    assert_eq!(second, Outcome::Made);
}

#[test]
fn a_run_called_off_before_its_first_piece_has_no_progress() {
    let bench = Bench::new();
    let film = bench.film(10);

    let outcome = bench.small().make(&film, 0, &|| true);

    assert_eq!(outcome, Outcome::Stopped);
    assert_eq!(
        bench.small().standing(&film),
        Standing::Unmade { progress: None }
    );
}

#[test]
fn a_server_too_slow_for_every_encode_refuses_every_title() {
    let bench = Bench::new();
    let film = bench.film(10);
    let gone_in_a_blink = Source {
        duration: Duration::from_millis(1),
        ..film.clone()
    };

    let outcome = bench.small().make(&gone_in_a_blink, 0, &never);

    assert_eq!(outcome, Outcome::TooSlow);
    assert_eq!(bench.small().make(&film, 0, &never), Outcome::TooSlow);
    assert_eq!(bench.small().standing(&film), Standing::Refused);
    assert_eq!(bench.small().offer(&hours(&film, 2), 1), None);
}

#[test]
fn a_title_that_cannot_be_encoded_is_refused_and_leaves_the_others_alone() {
    let bench = Bench::new();
    let broken = bench.dir.path().join("broken.mkv");
    std::fs::write(&broken, "not a film").unwrap();
    let broken = source(broken, 10);
    let film = bench.film(10);

    let outcome = bench.small().make(&broken, 0, &never);

    assert!(matches!(outcome, Outcome::Failed(_)), "{outcome:?}");
    assert_eq!(bench.small().standing(&broken), Standing::Refused);
    assert_eq!(
        bench.small().standing(&film),
        Standing::Unmade { progress: None }
    );
}

#[test]
fn a_title_with_nowhere_to_go_or_no_piece_to_join_fails_with_the_reason() {
    let bench = Bench::new();
    let film = bench.film(1);
    let _ = std::fs::remove_dir_all(bench.root());
    std::fs::write(bench.root(), "").unwrap();

    let outcome = bench.small().make(&film, 0, &never);
    let joined = join::join((bench.dir.path(), 3), 0.0, &never);

    assert!(matches!(outcome, Outcome::Failed(_)), "{outcome:?}");
    assert_eq!(joined.unwrap_err().to_string(), "the title has no picture");
}

#[test]
fn a_title_whose_file_is_gone_is_refused() {
    let bench = Bench::new();
    let gone = source(bench.dir.path().join("gone.mkv"), 7200);

    let outcome = bench.small().make(&gone, 0, &never);

    assert!(matches!(outcome, Outcome::Failed(_)), "{outcome:?}");
    assert_eq!(bench.small().standing(&gone), Standing::Refused);
    assert_eq!(bench.small().offer(&gone, 1), None);
}

#[test]
fn a_piece_that_opens_on_the_last_frame_of_the_film_is_not_skipped() {
    let bench = Bench::new();
    let film = bench.film_whose_picture_ends(60.2, 180);

    let shown = [0, 1, 2].map(|index| Piece::of(&film, 5.0, index).has_pictures(&film.input));

    assert_eq!(shown, [true, true, false]);
}

#[test]
fn making_a_picture_small_first_makes_room_for_all_of_it() {
    let bench = Bench::new();
    let film = bench.film(120);
    let picture = 120 * LADDER[0].bytes_per_second;
    let left = bench.root().join("left.mp4");
    std::fs::write(&left, [0; 10]).unwrap();
    let hours_ago = SystemTime::now() - Duration::from_secs(12 * 3600);
    std::fs::File::open(&left).unwrap().set_modified(hours_ago).unwrap();
    let make_and_look = |budget| {
        bench.small().make(&film, budget, &|| true);
        left.exists()
    };

    assert!(make_and_look(picture + 10));
    assert!(!make_and_look(picture + 9));
}
