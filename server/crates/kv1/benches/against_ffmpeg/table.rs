use std::fmt::Write;

use super::cost::Cost;
use super::films::{Films, SECONDS};

pub struct Row {
    pub said: &'static str,
    pub ours: Option<Cost>,
    pub ffmpeg: Option<Cost>,
}

/// The table of the README.
pub fn of(rows: &[Row], films: &Films) -> String {
    let film = std::fs::metadata(films.at("eac3.mkv")).map_or(0, |film| film.len());
    let mut table = format!(
        "A film of {} minutes, {} MB, on {}. Milliseconds of processor, then megabytes of\nmemory. ffmpeg is {}, by its own count, which leaves out what it takes to start.\n\n\
         | Work | Here | ffmpeg | Less processor | Read here |\n| --- | ---: | ---: | ---: | ---: |\n",
        SECONDS / 60,
        film / 1_000_000,
        machine(),
        version(),
    );
    for row in rows {
        let less = row.ours.zip(row.ffmpeg);
        let less = less
            .map(|(ours, theirs)| format!("{} times", short(theirs.processor / ours.processor)));
        let read = row
            .ours
            .and_then(|ours| ours.read)
            .map(|read| format!("{read:.1} MB"));
        let costs = format!("{} | {}", told(row.ours), told(row.ffmpeg));
        let more = format!(
            "{} | {}",
            less.unwrap_or_default(),
            read.unwrap_or_default()
        );
        let _ = writeln!(table, "| {} | {costs} | {more} |", row.said);
    }
    table
}

fn told(cost: Option<Cost>) -> String {
    let Some(cost) = cost else {
        return "none".to_owned();
    };
    let took = short(cost.processor * 1000.0);
    format!("{took} ms, {:.0} MB", cost.memory)
}

fn short(number: f64) -> String {
    let digits = usize::from(number < 10.0);
    format!("{number:.digits$}")
}

fn machine() -> String {
    let told = std::fs::read_to_string("/proc/cpuinfo").unwrap_or_default();
    let name = told
        .lines()
        .find_map(|line| line.strip_prefix("model name")?.split_once(": "));
    name.map_or_else(
        || std::env::consts::ARCH.to_owned(),
        |(_, name)| name.to_owned(),
    )
}

fn version() -> String {
    let told = std::process::Command::new("ffmpeg")
        .arg("-version")
        .output()
        .map(|told| told.stdout)
        .unwrap_or_default();
    String::from_utf8_lossy(&told)
        .split_whitespace()
        .nth(2)
        .unwrap_or("not here")
        .to_owned()
}
