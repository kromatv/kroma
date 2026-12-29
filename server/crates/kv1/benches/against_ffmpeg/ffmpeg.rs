use std::path::Path;
use std::process::Command;

use super::cost::Cost;
use super::films::Films;

/// What ffmpeg takes to do as it is `told` on `film`, or `None` where it has no way
/// to.
pub fn cost(told: &str, film: &Path, films: &Films) -> Option<Cost> {
    let out = films.scratch();
    let _ = std::fs::remove_dir_all(&out);
    std::fs::create_dir_all(&out).ok()?;
    let word = |word: &str| {
        word.replace("FILM", &film.display().to_string())
            .replace("OUT", &out.display().to_string())
    };
    let told: Vec<String> = told.split_whitespace().map(word).collect();
    if told.is_empty() {
        return None;
    }
    let done = Command::new("ffmpeg")
        .args(["-hide_banner", "-nostdin", "-nostats", "-benchmark", "-y"])
        .args(told)
        .output()
        .ok()?;
    let _ = std::fs::remove_dir_all(&out);
    let said = String::from_utf8_lossy(&done.stderr).into_owned();
    let value = |name: &str| {
        let at = said.rfind(name)? + name.len();
        said[at..]
            .split(|c: char| !(c.is_ascii_digit() || c == '.'))
            .next()?
            .parse::<f64>()
            .ok()
    };
    done.status.success().then_some(())?;
    Some(Cost {
        waited: value("rtime=")?,
        processor: value("utime=")? + value("stime=")?,
        memory: value("maxrss=")? / 1024.0,
        read: None,
    })
}
