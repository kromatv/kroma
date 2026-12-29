use std::path::{Path, PathBuf};
use std::process::Command;

use super::pgs;

/// How long a film to measure with lasts.
pub const SECONDS: u32 = 120;
const VIDEO: [&str; 14] = [
    "-c:v",
    "libx264",
    "-preset",
    "ultrafast",
    "-g",
    "48",
    "-b:v",
    "20M",
    "-minrate",
    "20M",
    "-maxrate",
    "20M",
    "-x264-params",
    "nal-hrd=cbr",
];
const SOUNDS: [(&str, &[&str]); 7] = [
    ("aac", &["-c:a", "aac", "-b:a", "192k", "-ac", "2"]),
    ("eac3", &["-c:a", "eac3", "-b:a", "640k"]),
    ("ac3", &["-c:a", "ac3", "-b:a", "640k"]),
    ("dts", &["-c:a", "dca", "-strict", "-2", "-b:a", "1509k"]),
    ("truehd", &["-c:a", "truehd", "-strict", "-2", "-ac", "2"]),
    ("flac", &["-c:a", "flac"]),
    (
        "opus",
        &["-c:a", "libopus", "-b:a", "448k", "-mapping_family", "1"],
    ),
];

/// The films every work is measured on, one for each kind of sound and one with
/// subtitles.
pub struct Films {
    dir: PathBuf,
}

impl Films {
    pub fn made() -> Result<Self, String> {
        let target = std::env::var_os("CARGO_TARGET_DIR").map_or_else(
            || Path::new(env!("CARGO_MANIFEST_DIR")).join("../../target"),
            PathBuf::from,
        );
        let films = Self {
            dir: target.join("films"),
        };
        std::fs::create_dir_all(&films.dir).map_err(|error| error.to_string())?;
        let picture = films.at("picture.mkv");
        films.make(
            &picture,
            &[&pictures()[..], &["-an".into()], &VIDEO.map(String::from)].concat(),
        )?;
        for (name, coded) in SOUNDS {
            let coded: Vec<String> = coded.iter().map(ToString::to_string).collect();
            let both = ["-map", "0:v", "-map", "1:a", "-c:v", "copy"].map(String::from);
            films.make(
                &films.at(&format!("{name}.mkv")),
                &[&from(&picture)[..], &sound(), &both, &coded].concat(),
            )?;
        }
        let copied = [
            &from(&films.at("eac3.mkv"))[..],
            &["-c", "copy"].map(String::from),
        ];
        films.make(&films.at("eac3.mp4"), &copied.concat())?;
        films.with_subtitles()?;
        Ok(films)
    }

    pub fn at(&self, name: &str) -> PathBuf {
        self.dir.join(name)
    }

    /// Where ffmpeg may write.
    pub fn scratch(&self) -> PathBuf {
        self.dir.join("scratch")
    }

    fn with_subtitles(&self) -> Result<(), String> {
        let film = self.at("subtitles.mkv");
        let (lines, pictures) = (self.dir.join("lines.srt"), self.dir.join("pictures.sup"));
        let written = std::fs::write(&lines, pgs::lines(SECONDS))
            .and_then(|()| std::fs::write(&pictures, pgs::pictures(SECONDS)));
        written.map_err(|error| error.to_string())?;
        let maps = [
            "-map", "0", "-map", "1", "-map", "1", "-map", "2", "-c", "copy", "-c:s:1", "ass",
        ]
        .map(String::from);
        self.make(
            &film,
            &[
                &from(&self.at("eac3.mkv"))[..],
                &from(&lines),
                &from(&pictures),
                &maps,
            ]
            .concat(),
        )
    }

    fn make(&self, at: &Path, args: &[String]) -> Result<(), String> {
        if at.is_file() {
            return Ok(());
        }
        eprintln!("making {}", at.display());
        let half = at.with_file_name(format!(
            "half.{}",
            at.file_name().unwrap_or_default().display()
        ));
        let done = Command::new("ffmpeg")
            .args(["-v", "error", "-nostdin", "-y"])
            .args(args)
            .arg(&half)
            .status();
        match done {
            Ok(status) if status.success() => {
                std::fs::rename(&half, at).map_err(|error| error.to_string())
            }
            Ok(_) => Err(format!("ffmpeg refused {args:?}")),
            Err(error) => Err(error.to_string()),
        }
    }
}

fn from(at: &Path) -> Vec<String> {
    vec!["-i".into(), at.display().to_string()]
}

fn pictures() -> Vec<String> {
    let pictures = format!("testsrc2=size=1280x720:rate=24:duration={SECONDS}");
    ["-f", "lavfi", "-i", &pictures].map(String::from).to_vec()
}

// Six rooms, each with its own noise and tone: what a coder finds hard and easy.
fn sound() -> Vec<String> {
    let rooms: Vec<String> = (1..=6)
        .map(|room| format!("0.2*sin({room}*220*2*PI*t)+0.05*random({room})"))
        .collect();
    let sound = format!(
        "aevalsrc='{}':channel_layout=5.1:sample_rate=48000:duration={SECONDS}",
        rooms.join("|")
    );
    ["-f", "lavfi", "-i", &sound].map(String::from).to_vec()
}
