//! What a minute of each kind of sound costs, read and made into AAC.
//!
//! ```sh
//! cargo bench -p kv1-sound --bench speed # prints the table of the README
//! ```

#[path = "../tests/support/mod.rs"]
mod support;

use std::fmt::Write;
use std::time::{Duration, Instant};

use kv1_sound::Converter;
use support::{Track, tracks};

const MINUTE: Duration = Duration::from_secs(60);
const TIMES: usize = 5;

fn main() {
    println!("{}", table());
}

fn table() -> String {
    let mut table = String::from(
        "| Sound | A minute of it takes | Times quicker than heard |\n| --- | ---: | ---: |\n",
    );
    for track in tracks() {
        let least = (0..TIMES).map(|_| minute(&track)).min().unwrap_or_default();
        let quicker = MINUTE.as_secs_f64() / least.as_secs_f64();
        let took = least.as_secs_f64() * 1000.0;
        let _ = writeln!(table, "| {} | {took:.0} ms | {quicker:.0} |", track.name);
    }
    table
}

fn minute(track: &Track) -> Duration {
    let samples = MINUTE.as_secs() * u64::from(track.stream.rate());
    let count = samples / u64::from(track.stream.lasting());
    let blocks = track.blocks.iter().cycle().take(count as usize);
    let mut converter = Converter::new(&track.stream, (0, 0));

    let begun = Instant::now();
    let frames = converter.convert(blocks.map(Vec::as_slice));
    let took = begun.elapsed();

    assert!(!frames.bytes.is_empty());
    took
}
