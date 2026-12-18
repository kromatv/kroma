//! Audio a client cannot decode, re-encoded to the one format every client plays.

/// The arguments that re-encode the audio streams `spec` selects (`":a"` for
/// every one, `":a:1"` for the second) to stereo AAC at 192 kb/s, with the fast
/// coder: at this rate it is the better of the encoder's two, and twice as quick.
pub fn stereo(spec: &str) -> Vec<String> {
    [
        ("-c", "aac"),
        ("-aac_coder", "fast"),
        ("-ac", "2"),
        ("-b", "192k"),
    ]
    .into_iter()
    .flat_map(|(flag, value)| [format!("{flag}{spec}"), value.to_owned()])
    .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_flag_names_the_streams_it_was_given() {
        assert_eq!(
            stereo(":a:1"),
            [
                "-c:a:1",
                "aac",
                "-aac_coder:a:1",
                "fast",
                "-ac:a:1",
                "2",
                "-b:a:1",
                "192k"
            ]
        );
    }
}
