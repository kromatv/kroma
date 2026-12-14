//! The pictures a video file carries inside it: a Matroska attachment, an MP4
//! cover, any stream ffprobe marks as an attached picture.

use std::path::Path;
use std::process::Command;

use crate::input;

use super::ffprobe_output::{FfStream, FfprobeOutput};

const PICTURE_ARGS: [&str; 12] = [
    "-v",
    "error",
    "-probesize",
    "32",
    "-analyzeduration",
    "0",
    "-select_streams",
    "v",
    "-show_entries",
    "stream=index,width,height:stream_disposition=attached_pic:stream_tags=filename",
    "-of",
    "json",
];

/// A picture a video file carries inside it.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct AttachedPicture {
    /// Its stream's index in the file, as `-map 0:<stream>` names it.
    pub stream: u32,
    /// The name the file gives it, `cover.jpg`: a Matroska attachment has one,
    /// an MP4 cover has none.
    pub name: Option<String>,
    pub width: u32,
    pub height: u32,
}

pub(super) fn attached_pictures(streams: &[FfStream]) -> Vec<AttachedPicture> {
    streams.iter().filter_map(attached_picture).collect()
}

fn attached_picture(stream: &FfStream) -> Option<AttachedPicture> {
    let disposition = stream.disposition.as_ref()?;
    if disposition.attached_pic != Some(1) {
        return None;
    }
    Some(AttachedPicture {
        stream: stream.index?,
        name: stream.tags.as_ref().and_then(|tags| tags.filename.clone()),
        width: stream.width?,
        height: stream.height?,
    })
}

/// The pictures attached to the video at `path`, from a probe that reads no
/// more of it than its header and first packet. `None` when ffprobe could not
/// be run or was stopped before it answered; a file it refused carries none.
pub fn probe_attached_pictures(path: &Path) -> Option<Vec<AttachedPicture>> {
    let out = Command::new("ffprobe")
        .args(PICTURE_ARGS)
        .args(input::file(path))
        .output()
        .ok()?;
    out.status.code()?;
    let raw: Option<FfprobeOutput> = serde_json::from_slice(&out.stdout).ok();
    Some(raw.map_or_else(Vec::new, |raw| attached_pictures(&raw.streams)))
}

#[cfg(test)]
mod tests {
    use std::ffi::OsStr;
    use std::path::PathBuf;

    use super::*;

    fn pictures_of(json: &str) -> Vec<AttachedPicture> {
        let raw: FfprobeOutput = serde_json::from_str(json).unwrap();
        attached_pictures(&raw.streams)
    }

    fn make(graph: &str, args: &[&OsStr]) -> bool {
        let made = Command::new("ffmpeg")
            .args(["-y", "-loglevel", "error"])
            .args(input::generated(graph))
            .args(args)
            .status();
        matches!(made, Ok(status) if status.success())
    }

    fn film_with_a_cover(dir: &Path) -> Option<PathBuf> {
        let cover = dir.join("cover.jpg");
        let film = dir.join("film.mkv");
        let still = ["-frames:v".as_ref(), "1".as_ref(), cover.as_os_str()];
        let attach = [
            "-t".as_ref(),
            "1".as_ref(),
            "-attach".as_ref(),
            cover.as_os_str(),
            "-metadata:s:t:0".as_ref(),
            "mimetype=image/jpeg".as_ref(),
            film.as_os_str(),
        ];
        let made =
            make("testsrc=size=60x90:rate=1", &still) && make("testsrc=size=64x36:rate=5", &attach);
        made.then_some(film)
    }

    #[test]
    fn a_matroska_attachment_keeps_its_name_and_its_size() {
        let pictures = pictures_of(
            r#"{"streams":[
                {"index":0,"codec_type":"video","width":1920,"height":1080,"disposition":{"attached_pic":0}},
                {"index":2,"codec_type":"video","width":600,"height":900,
                 "disposition":{"attached_pic":1},"tags":{"filename":"cover.jpg","mimetype":"image/jpeg"}}]}"#,
        );

        assert_eq!(
            pictures,
            vec![AttachedPicture {
                stream: 2,
                name: Some("cover.jpg".into()),
                width: 600,
                height: 900,
            }]
        );
    }

    #[test]
    fn an_mp4_cover_has_no_name() {
        let pictures = pictures_of(
            r#"{"streams":[{"index":3,"codec_type":"video","width":600,"height":900,
                "disposition":{"attached_pic":1}}]}"#,
        );

        assert_eq!(pictures[0].name, None);
        assert_eq!(pictures[0].stream, 3);
    }

    #[test]
    fn a_picture_whose_size_nothing_measured_is_passed_over() {
        let pictures = pictures_of(
            r#"{"streams":[{"index":1,"codec_type":"video","disposition":{"attached_pic":1}}]}"#,
        );

        assert!(pictures.is_empty());
    }

    #[test]
    fn a_video_stream_not_marked_as_a_picture_is_not_one() {
        let pictures = pictures_of(
            r#"{"streams":[{"index":2,"codec_type":"video","width":600,"height":900}]}"#,
        );

        assert!(pictures.is_empty());
    }

    #[test]
    fn the_pictures_attached_to_a_matroska_file_are_read_from_it() {
        let dir = kroma_testing::temp_dir("attached-pictures");
        let Some(film) = film_with_a_cover(dir.path()) else {
            return;
        };

        let pictures = probe_attached_pictures(&film).expect("ffprobe answered");

        assert_eq!(pictures.len(), 1);
        assert_eq!(pictures[0].name.as_deref(), Some("cover.jpg"));
        assert_eq!((pictures[0].width, pictures[0].height), (60, 90));
    }

    #[test]
    fn a_file_ffprobe_cannot_open_carries_no_picture() {
        let dir = kroma_testing::temp_dir("attached-pictures-none");
        let broken = dir.path().join("broken.mkv");
        std::fs::write(&broken, b"not a film").unwrap();

        let pictures = probe_attached_pictures(&broken);

        assert!(pictures.is_none_or(|pictures| pictures.is_empty()));
    }
}
