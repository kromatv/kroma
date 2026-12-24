//! WebVTT cues out of what a window decoded to: the words between two times.

/// One decoded token that is not an instruction: a moment of the window, in
/// seconds, or a piece of a word.
pub enum Heard {
    Time(f64),
    Word(u32),
}

/// The cues of a window that starts at `offset` seconds.
pub fn of(
    heard: impl Iterator<Item = Heard>,
    offset: f64,
    text_of: &dyn Fn(&[u32]) -> String,
) -> String {
    let mut cues = String::new();
    let mut start: Option<f64> = None;
    let mut words: Vec<u32> = Vec::new();
    for one in heard {
        match one {
            Heard::Word(id) => words.push(id),
            Heard::Time(at) => {
                let end = offset + at;
                if let Some(start) = start.replace(end) {
                    cues.push_str(&cue(start, end, text_of(&words).trim()));
                }
                words.clear();
            }
        }
    }
    cues
}

fn cue(start: f64, end: f64, text: &str) -> String {
    if text.is_empty() {
        return String::new();
    }
    format!("{} --> {}\n{text}\n\n", clock(start), clock(end))
}

fn clock(seconds: f64) -> String {
    let ms = (seconds.max(0.0) * 1000.0).round() as u64;
    let (s, m, h) = (ms / 1000 % 60, ms / 60_000 % 60, ms / 3_600_000);
    format!("{h:02}:{m:02}:{s:02}.{:03}", ms % 1000)
}

#[cfg(test)]
mod tests {
    use super::Heard::{Time, Word};
    use super::*;

    fn spelled(ids: &[u32]) -> String {
        ids.iter().map(|id| format!(" w{id}")).collect()
    }

    fn cues(heard: Vec<Heard>, offset: f64) -> String {
        of(heard.into_iter(), offset, &spelled)
    }

    #[test]
    fn the_words_between_two_times_are_a_cue() {
        let heard = vec![Time(0.0), Word(1), Word(2), Time(2.5)];

        assert_eq!(cues(heard, 0.0), "00:00:00.000 --> 00:00:02.500\nw1 w2\n\n");
    }

    #[test]
    fn a_later_window_starts_at_its_own_offset() {
        let heard = vec![Time(1.0), Word(7), Time(2.0)];

        assert_eq!(cues(heard, 3630.0), "01:00:31.000 --> 01:00:32.000\nw7\n\n");
    }

    #[test]
    fn the_end_of_a_cue_starts_the_next_one() {
        let heard = vec![Time(0.0), Word(1), Time(1.0), Word(2), Time(1.5)];

        assert_eq!(
            cues(heard, 0.0),
            "00:00:00.000 --> 00:00:01.000\nw1\n\n00:00:01.000 --> 00:00:01.500\nw2\n\n"
        );
    }

    #[test]
    fn a_silence_makes_no_cue() {
        assert_eq!(cues(vec![Time(0.0), Time(4.0)], 0.0), "");
    }

    #[test]
    fn words_no_time_follows_are_left_out() {
        assert_eq!(cues(vec![Word(1), Time(0.0), Word(2)], 0.0), "");
    }

    #[test]
    fn a_time_that_rounds_up_to_a_minute_reads_as_the_minute() {
        assert_eq!(clock(59.9999), "00:01:00.000");
        assert_eq!(clock(-1.0), "00:00:00.000");
    }
}
