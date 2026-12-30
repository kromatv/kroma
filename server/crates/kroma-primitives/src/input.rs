//! The one way an ffmpeg or ffprobe command names its input.

use std::ffi::{OsStr, OsString};

const LOCAL_PROTOCOLS: &str = "file";

/// The arguments that make `path` the input, for ffmpeg and ffprobe alike. Only
/// the `file` protocol is whitelisted: a URL, or a playlist naming one, is refused.
pub fn file(path: impl AsRef<OsStr>) -> [OsString; 4] {
    [
        "-protocol_whitelist".into(),
        LOCAL_PROTOCOLS.into(),
        "-i".into(),
        path.as_ref().to_os_string(),
    ]
}

/// [`file`], with the demuxer named when `format` is: the input is then read as
/// that format whatever its bytes look like, so a file cannot pass itself off
/// as a playlist or a script that names other files.
pub fn file_as(format: Option<&str>, path: impl AsRef<OsStr>) -> Vec<OsString> {
    let named = format
        .into_iter()
        .flat_map(|format| [OsString::from("-f"), OsString::from(format)]);
    [OsString::from("-protocol_whitelist"), OsString::from(LOCAL_PROTOCOLS)]
        .into_iter()
        .chain(named)
        .chain([OsString::from("-i"), path.as_ref().to_os_string()])
        .collect()
}

/// The arguments that make a lavfi graph (`testsrc=...`, `color=...`) the input,
/// under the same whitelist as [`file`].
pub fn generated(graph: &str) -> [OsString; 6] {
    only(LOCAL_PROTOCOLS, "lavfi", graph)
}

/// The arguments that make what the command is written the input, read as `format`.
/// Nothing but that pipe is whitelisted.
pub fn written_to_it(format: &str) -> [OsString; 6] {
    written_to(0, format)
}

/// [`written_to_it`] by another pipe of the command than the first.
pub fn written_to(pipe: i32, format: &str) -> [OsString; 6] {
    only("pipe", format, &format!("pipe:{pipe}"))
}

fn only(protocol: &str, format: &str, input: &str) -> [OsString; 6] {
    ["-protocol_whitelist", protocol, "-f", format, "-i", input].map(OsString::from)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn what_a_command_is_written_whitelists_no_file() {
        assert_eq!(
            written_to_it("mp4"),
            ["-protocol_whitelist", "pipe", "-f", "mp4", "-i", "pipe:0"]
        );
        assert_eq!(written_to(7, "mp4")[5], "pipe:7");
    }

    #[test]
    fn a_named_format_comes_before_the_input() {
        let args = file_as(Some("srt"), "/s/a.srt");

        assert_eq!(
            args,
            ["-protocol_whitelist", "file", "-f", "srt", "-i", "/s/a.srt"]
        );
    }

    #[test]
    fn a_file_input_whitelists_only_files_ahead_of_the_input_flag() {
        let args = file("/media/film.mkv");

        assert_eq!(
            args,
            ["-protocol_whitelist", "file", "-i", "/media/film.mkv"]
        );
    }

    #[test]
    fn a_generated_input_whitelists_only_files_ahead_of_the_graph() {
        let args = generated("testsrc=size=64x48");

        assert_eq!(
            args,
            [
                "-protocol_whitelist",
                "file",
                "-f",
                "lavfi",
                "-i",
                "testsrc=size=64x48"
            ]
        );
    }

    #[test]
    fn no_format_reads_the_input_as_file_does() {
        assert_eq!(file_as(None, "/s/a.srt"), file("/s/a.srt"));
    }
}
