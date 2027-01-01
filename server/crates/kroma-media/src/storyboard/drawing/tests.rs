use std::path::Path;
use std::process::Command;

use crate::ffmpeg_gate::Footprint;
use crate::input;
use crate::storyboard::{Decode, Grabber};

use super::*;

fn video(hdr: bool) -> VideoStream {
    VideoStream {
        hdr,
        ..VideoStream::default()
    }
}

fn size_of(picture: &Path) -> String {
    let read = Command::new("ffprobe")
        .args(["-v", "error", "-show_entries", "stream=codec_name,width,height"])
        .args(["-of", "csv=p=0"])
        .args(input::file(picture))
        .output()
        .unwrap();
    String::from_utf8(read.stdout).unwrap().trim().to_owned()
}

fn grabbed(size: &str, drawing: Drawing) -> String {
    let dir = kroma_testing::temp_dir("drawing");
    let film = dir.path().join("film.mp4");
    let made = Command::new("ffmpeg")
        .args(["-v", "error", "-y"])
        .args(input::generated(&format!("testsrc=size={size}:rate=10:duration=1")))
        .args(["-c:v", "libx264", "-pix_fmt", "yuv420p"])
        .arg(&film)
        .status();
    assert!(made.unwrap().success());
    let grabber = Grabber {
        input: film.to_str().unwrap(),
        decode: Decode::Keyframes,
        drawing,
        need: Footprint::LIGHT,
        cancel: &|| false,
    };
    grabber.grab(&[0], dir.path()).unwrap();
    size_of(&dir.path().join(drawing.name_of(0)))
}

#[test]
fn a_whole_picture_keeps_its_shape_and_is_never_made_larger() {
    assert_eq!(grabbed("1280x536", Drawing::Whole), "mjpeg,640,268");
    assert_eq!(grabbed("320x240", Drawing::Whole), "mjpeg,320,240");
}

#[test]
fn a_picture_in_high_dynamic_range_is_brought_to_ordinary_light() {
    let drawing = Drawing::whole(Some(&video(true)));

    assert_eq!(drawing, Drawing::WholeInSdr);
    assert!(drawing.args()[1].contains(TO_SDR));
    assert!(!Drawing::Whole.args()[1].contains(TO_SDR));
}

#[test]
fn one_in_ordinary_light_or_not_known_is_drawn_as_it_is() {
    assert_eq!(Drawing::whole(Some(&video(false))), Drawing::Whole);
    assert_eq!(Drawing::whole(None), Drawing::Whole);
}
