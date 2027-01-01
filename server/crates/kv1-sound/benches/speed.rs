//! What a minute of each kind of sound costs, read and made into AAC for two
//! speakers or for six, or into AC-3 for six.
//!
//! ```sh
//! cargo bench -p kv1-sound --bench speed # prints the table of the README
//! ```

#[path = "../tests/support/mod.rs"]
mod support;

use std::fmt::Write;
use std::time::{Duration, Instant};

use kv1_sound::{Converter, Form};
use support::{Track, tracks};

const MINUTE: Duration = Duration::from_secs(60);
const TIMES: usize = 5;

fn main() {
    println!("{}", table());
}

fn table() -> String {
    let mut table = String::from(
        "| Sound | A minute made stereo AAC | A minute made AAC 5.1 | A minute made AC-3 5.1 |\n\
         | --- | ---: | ---: | ---: |\n",
    );
    for track in tracks() {
        let forms = [Form::Stereo, Form::Room, Form::Cinema];
        let [stereo, room, cinema] = forms.map(|form| least(&track, form));
        let _ = writeln!(table, "| {} | {stereo} | {room} | {cinema} |", track.name);
    }
    table
}

fn least(track: &Track, form: Form) -> String {
    let least = (0..TIMES)
        .map(|_| minute(track, form))
        .min()
        .unwrap_or_default();
    let quicker = MINUTE.as_secs_f64() / least.as_secs_f64();
    let took = least.as_secs_f64() * 1000.0;
    format!("{took:.0} ms, {quicker:.0} times quicker than heard")
}

fn minute(track: &Track, form: Form) -> Duration {
    let samples = MINUTE.as_secs() * u64::from(track.stream.rate());
    let count = samples / u64::from(track.stream.lasting());
    let blocks = track.blocks.iter().cycle().take(count as usize);
    let mut converter = Converter::new(&track.stream, form, (0, 0));

    let begun = Instant::now();
    let frames = converter.convert(blocks.map(Vec::as_slice));
    let took = begun.elapsed();

    assert!(!frames.bytes.is_empty());
    took
}
