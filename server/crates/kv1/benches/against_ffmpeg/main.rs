//! Every part of the library beside what ffmpeg takes for the same work.
//!
//! ```sh
//! cargo bench -p kv1              # measures, and prints the table of the README
//! cargo bench -p kv1 -- subtitles # the lines whose name holds a word
//! ```
//!
//! The films are made by ffmpeg the first time, under `target/films`. Each work
//! is done in a process of its own, a few times, and the quickest one counts.

mod cost;
mod ffmpeg;
mod films;
mod ours;
mod pgs;
mod table;
mod works;

use std::process::ExitCode;

use cost::Cost;
use films::Films;
use table::Row;
use works::{WORKS, Work};

const TIMES: usize = 5;

fn main() -> ExitCode {
    let args: Vec<String> = std::env::args()
        .skip(1)
        .filter(|arg| arg != "--bench")
        .collect();
    if let [ours::CHILD, work, film] = args.iter().map(String::as_str).collect::<Vec<_>>()[..] {
        return ours::work(work, film.as_ref());
    }
    match Films::made() {
        Ok(films) => println!("{}", table::of(&measured(args.first(), &films), &films)),
        Err(error) => {
            eprintln!("the films to measure with could not be made: {error}");
            return ExitCode::FAILURE;
        }
    }
    ExitCode::SUCCESS
}

fn measured(word: Option<&String>, films: &Films) -> Vec<Row> {
    let is_asked = |work: &&Work| word.is_none_or(|word| work.said.contains(word.as_str()));
    WORKS
        .iter()
        .filter(is_asked)
        .map(|work| row(work, films))
        .collect()
}

fn row(work: &Work, films: &Films) -> Row {
    eprintln!("{}", work.said);
    let film = films.at(work.film);
    Row {
        said: work.said,
        ours: least(|| ours::cost(work.said, &film)),
        ffmpeg: least(|| ffmpeg::cost(work.ffmpeg, &film, films)),
    }
}

fn least(cost: impl Fn() -> Option<Cost>) -> Option<Cost> {
    let costs = (0..TIMES).filter_map(|_| cost());
    costs.min_by(|one, other| one.processor.total_cmp(&other.processor))
}
