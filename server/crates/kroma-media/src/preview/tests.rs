use std::process::Command;

use kroma_testing::{temp_dir, TempDir};

use super::*;
use crate::input;
use crate::storyboard::{encode_jpeg, TILE_H, TILE_W};

const NEVER: &dyn Fn() -> bool = &|| false;

struct Studio {
    dir: TempDir,
}

impl Studio {
    fn new() -> Self {
        Self {
            dir: temp_dir("preview"),
        }
    }

    fn at(&self, name: &str) -> PathBuf {
        self.dir.path().join(name)
    }

    fn desk<'a>(&'a self, film: &'a Film) -> Desk<'a> {
        Desk {
            film,
            scratch: self.dir.path(),
            stop: NEVER,
        }
    }

    fn film(&self, graph: &str, seconds: u64) -> Film {
        let input = self.at("film.mp4");
        ffmpeg(
            &[
                &input::generated(graph).map(|arg| arg.into_string().unwrap())[..],
                &["-c:v", "libx264", "-preset", "ultrafast", "-g", "24"].map(String::from)[..],
                &[input.to_string_lossy().into_owned()][..],
            ]
            .concat(),
        );
        Film {
            input,
            duration: Duration::from_secs(seconds),
            video: None,
            sound: None,
        }
    }

    fn film_heard(&self, seconds: u64) -> Film {
        let picture = self.film("testsrc=size=160x90:rate=12:duration=30", seconds);
        let input = self.at("heard.mkv");
        let mut args = input::file(&picture.input).map(|arg| arg.into_string().unwrap()).to_vec();
        for tone in ["sine=frequency=440:duration=30", "sine=frequency=880:duration=30"] {
            args.extend(input::generated(tone).map(|arg| arg.into_string().unwrap()));
        }
        args.extend(["-map", "0", "-map", "1", "-map", "2"].map(String::from));
        args.extend(["-c:v", "copy", "-c:a", "aac"].map(String::from));
        args.push(input.to_string_lossy().into_owned());
        ffmpeg(&args);
        Film {
            input,
            sound: Some(0),
            ..picture
        }
    }

    fn film_with_its_clock_and_chapters(&self) -> Film {
        let picture = self.film("testsrc=size=160x90:rate=24:duration=30", 30);
        let (chapters, input) = (self.at("chapters.txt"), self.at("clocked.mp4"));
        let named = "[CHAPTER]\nTIMEBASE=1/1\nSTART=0\nEND=30\ntitle=One\n";
        std::fs::write(&chapters, format!(";FFMETADATA1\n{named}")).unwrap();
        let mut args = input::file(&picture.input).map(|arg| arg.into_string().unwrap()).to_vec();
        args.extend(["-f", "ffmetadata"].map(String::from));
        args.extend(input::file(&chapters).map(|arg| arg.into_string().unwrap()));
        args.extend(["-map_chapters", "1", "-c", "copy", "-timecode", "10:00:00:00"].map(String::from));
        args.push(input.to_string_lossy().into_owned());
        ffmpeg(&args);
        Film { input, ..picture }
    }

    fn sheet(&self, plan: Plan) -> PathBuf {
        let (png, sheet) = (self.at("sheet.png"), self.at("sheet.jpg"));
        let graph = format!(
            "testsrc=size={}x{}:rate=1:duration=1",
            plan.cols * TILE_W,
            plan.rows * TILE_H
        );
        let mut args = input::generated(&graph)
            .map(|arg| arg.into_string().unwrap())
            .to_vec();
        args.extend([
            "-frames:v".into(),
            "1".into(),
            png.to_string_lossy().into_owned(),
        ]);
        ffmpeg(&args);
        encode_jpeg(&png, &sheet).unwrap();
        sheet
    }
}

fn ffmpeg(args: &[String]) {
    let made = Command::new("ffmpeg")
        .args(["-v", "error", "-nostdin", "-y"])
        .args(args)
        .status()
        .expect("run ffmpeg");
    assert!(made.success(), "ffmpeg refused {args:?}");
}

fn read(file: &Path, entries: &str) -> String {
    let said = Command::new("ffprobe")
        .args(["-v", "error", "-show_entries", entries, "-of", "csv=p=0"])
        .args(input::file(file))
        .output()
        .expect("run ffprobe");
    String::from_utf8_lossy(&said.stdout).trim().to_owned()
}

fn cut(scenes: &[Scene], format: Format) -> Cut<'_> {
    Cut { scenes, format }
}

fn scene(start: f64, lasts: f64) -> Scene {
    Scene { start, lasts }
}

fn a_film(video: Option<VideoStream>, seconds: u64) -> Film {
    Film {
        input: PathBuf::from("/films/a.mkv"),
        duration: Duration::from_secs(seconds),
        video,
        sound: None,
    }
}

#[test]
fn a_preview_lasts_as_long_as_its_scenes_and_its_index_comes_first() {
    let studio = Studio::new();
    let film = studio.film("testsrc=size=320x180:rate=24:duration=60", 60);
    let out = studio.at("out.mp4");
    let scenes = [scene(4.0, 9.0), scene(20.0, 11.5), scene(44.0, 14.0)];

    write(cut(&scenes, Format::H264), &studio.desk(&film), &out).unwrap();

    assert_eq!(read(&out, "stream=codec_name,nb_frames"), "h264,828");
    let bytes = std::fs::read(&out).unwrap();
    let place = |name: &[u8]| bytes.windows(4).position(|four| four == name).unwrap();
    assert!(place(b"moov") < place(b"mdat"));
}

#[test]
fn a_scene_whose_last_picture_outlasts_it_does_not_hold_the_next_one_back() {
    let studio = Studio::new();
    let film = studio.film("testsrc=size=160x90:rate=10:duration=20", 20);
    let out = studio.at("out.mp4");
    let scenes = [2.0, 7.0, 12.0].map(|start| scene(start, 1.01));

    write(cut(&scenes, Format::H264), &studio.desk(&film), &out).unwrap();

    let packets = read(&out, "packet=pts_time,flags");
    let opens = packets.lines().filter_map(|packet| packet.strip_suffix(",K__"));
    let at: Vec<String> = opens
        .map(|at| format!("{:.2}", at.parse::<f64>().unwrap()))
        .collect();
    assert_eq!(at, ["0.00", "1.01", "2.02"], "{packets}");
}

#[test]
fn a_preview_holds_its_picture_and_nothing_else_of_the_film() {
    let studio = Studio::new();
    let film = studio.film_with_its_clock_and_chapters();
    let out = studio.at("out.mp4");
    assert_eq!(read(&film.input, "stream=codec_type"), "video\nsubtitle\ndata");

    write(cut(&[scene(4.0, 2.0), scene(12.0, 1.0)], Format::H264), &studio.desk(&film), &out).unwrap();

    assert_eq!(read(&out, "stream=codec_type"), "video");
    assert_eq!(read(&out, "stream_tags=timecode:chapter=id"), "");
}

#[test]
fn every_format_this_ffmpeg_lists_can_be_written() {
    let studio = Studio::new();
    let film = studio.film("testsrc=size=160x90:rate=12:duration=10", 10);

    for format in Format::offered() {
        let out = studio.at("out.mp4");
        write(cut(&[scene(2.0, 3.0)], *format), &studio.desk(&film), &out).unwrap();
        assert_eq!(
            read(&out, "stream=width,height,nb_frames"),
            "160,90,36",
            "{format:?}"
        );
    }

    assert_eq!(Format::offered().first(), Some(&Format::H264));
}

#[test]
fn four_scenes_are_picked_in_the_order_of_the_film_and_none_twice() {
    let studio = Studio::new();
    let film = studio.film("testsrc=size=160x90:rate=12:duration=400", 400);
    let plan = Plan::for_duration(400.0);
    let sheet = studio.sheet(plan);

    let picked = pick(
        &Sheet {
            image: &sheet,
            plan,
        },
        &studio.desk(&film),
    )
    .unwrap();

    assert_eq!(picked.len(), SCENES);
    let after = |two: &[Scene]| two[1].start > two[0].start + two[0].lasts;
    assert!(picked.windows(2).all(after), "{picked:?}");
    assert!(
        picked[0].start > 20.0 && picked[3].start < 250.0,
        "{picked:?}"
    );
    let whole: f64 = picked.iter().map(|scene| scene.lasts).sum();
    assert!((36.0..=56.0).contains(&whole), "{picked:?}");
}

#[test]
fn a_film_with_no_scene_long_enough_gets_no_preview() {
    let studio = Studio::new();
    let film = studio.film("testsrc=size=160x90:rate=12:duration=2", 400);
    let plan = Plan::for_duration(400.0);
    let sheet = studio.sheet(plan);

    let refused = pick(
        &Sheet {
            image: &sheet,
            plan,
        },
        &studio.desk(&film),
    )
    .unwrap_err();

    assert_eq!(
        refused,
        Broken::Failed("only 0 scenes worth showing".to_owned())
    );
}

#[test]
fn a_sheet_smaller_than_its_grid_is_refused() {
    let studio = Studio::new();
    let plan = Plan::for_duration(400.0);
    let sheet = studio.sheet(Plan {
        cols: 2,
        rows: 2,
        ..plan
    });

    let film = a_film(None, 400);
    let refused = pick(
        &Sheet {
            image: &sheet,
            plan,
        },
        &studio.desk(&film),
    );

    assert!(refused
        .unwrap_err()
        .to_string()
        .contains("not the size it says"));
}

#[test]
fn work_called_off_leaves_no_preview() {
    let studio = Studio::new();
    let film = studio.film("testsrc=size=160x90:rate=12:duration=10", 10);
    let out = studio.at("out.mp4");
    let desk = Desk {
        stop: &|| true,
        ..studio.desk(&film)
    };

    let stopped = write(cut(&[scene(2.0, 3.0)], Format::H264), &desk, &out);

    assert_eq!(stopped, Err(Broken::Cancelled));
    assert!(!out.exists());
}

#[test]
fn work_started_again_keeps_the_scenes_already_made() {
    let studio = Studio::new();
    let film = studio.film("testsrc=size=160x90:rate=12:duration=10", 10);
    let out = studio.at("out.mp4");
    let scenes = [scene(1.0, 3.0), scene(5.0, 3.0)];
    write(cut(&scenes, Format::H264), &studio.desk(&film), &out).unwrap();
    std::fs::remove_file(&film.input).unwrap();

    write(cut(&scenes, Format::H264), &studio.desk(&film), &out).unwrap();

    assert_eq!(read(&out, "stream=nb_frames"), "72");
}

#[test]
fn a_few_minutes_or_dolby_vision_alone_cannot_be_previewed() {
    let profile = |number| {
        Some(VideoStream {
            dolby_vision_profile: Some(number),
            ..VideoStream::default()
        })
    };

    let can = [
        a_film(None, 299),
        a_film(None, 300),
        a_film(profile(5), 7200),
        a_film(profile(8), 7200),
    ]
    .map(|film| film.can_be_previewed());

    assert_eq!(can, [false, true, false, true]);
}

mod heard;
mod live;
mod window;
