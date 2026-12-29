use std::fmt::Write;

const HEAD: &str = "WEBVTT\n";
// How long a line stays whose end the film does not say.
const UNSAID: i64 = 5000;

/// A track of lines as WebVTT.
pub struct Vtt {
    written: String,
    waiting: Option<(i64, String)>,
}

impl Default for Vtt {
    fn default() -> Self {
        Self {
            written: HEAD.to_owned(),
            waiting: None,
        }
    }
}

impl Vtt {
    /// Adds what is said between two times in milliseconds. Where the end is not
    /// known, the line stays until the next one, or for a few seconds.
    pub fn add(&mut self, (from, until): (i64, Option<i64>), said: String) {
        self.end(from);
        match until {
            _ if said.is_empty() => {}
            Some(until) => self.write((from, until), &said),
            None => self.waiting = Some((from, said)),
        }
    }

    fn end(&mut self, next: i64) {
        if let Some((from, said)) = self.waiting.take() {
            self.write((from, next.clamp(from, from + UNSAID)), &said);
        }
    }

    fn write(&mut self, (from, until): (i64, i64), said: &str) {
        let (from, until) = (from.max(0), until.max(0));
        if from < until {
            let _ = writeln!(
                self.written,
                "\n{} --> {}\n{said}",
                Clock(from),
                Clock(until)
            );
        }
    }

    /// The file, or `None` where nothing is said in it.
    pub fn finish(mut self) -> Option<String> {
        self.end(i64::MAX);
        (self.written.len() > HEAD.len()).then_some(self.written)
    }
}

struct Clock(i64);

impl std::fmt::Display for Clock {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        let (seconds, thousandths) = (self.0 / 1000, self.0 % 1000);
        if seconds >= 3600 {
            write!(f, "{:02}:", seconds / 3600)?;
        }
        write!(
            f,
            "{:02}:{:02}.{thousandths:03}",
            seconds / 60 % 60,
            seconds % 60
        )
    }
}

#[cfg(test)]
mod tests;
