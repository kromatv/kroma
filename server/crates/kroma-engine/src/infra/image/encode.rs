use std::path::Path;
use std::process::Command;

use kroma_media::input;

/// A picture on disk, and the ffmpeg demuxer it is read with when that is not
/// left to ffmpeg.
#[derive(Clone, Copy)]
pub(crate) struct Picture<'a> {
    path: &'a Path,
    format: Option<&'static str>,
}

impl<'a> Picture<'a> {
    pub(crate) fn at(path: &'a Path) -> Self {
        Self { path, format: None }
    }

    pub(super) fn read_as(path: &'a Path, format: &'static str) -> Self {
        Self {
            path,
            format: Some(format),
        }
    }
}

/// How a WebP is written: its quality, cwebp's effort (0 to 6) and its width.
#[derive(Clone, Copy)]
pub(crate) struct Webp {
    pub quality: &'static str,
    pub effort: &'static str,
    pub width: Option<u32>,
}

impl Webp {
    // 80/6 keeps posters crisp at a fraction of JPEG's size.
    pub(crate) const POSTER: Self = Self {
        quality: "80",
        effort: "6",
        width: None,
    };

    pub(super) fn within(width: Option<u32>) -> Self {
        Self {
            width,
            ..Self::POSTER
        }
    }
}

/// Writes `picture` to `out`, never wider than `asked` or than it is. Prefers
/// `cwebp`; falls back to ffmpeg's libwebp encoder.
pub(crate) fn encode_webp(picture: Picture<'_>, out: &Path, asked: Webp) -> bool {
    // cwebp has no "shrink only" flag: `-resize 1280 0` blows a 320px logo up to
    // a blurry 1280. An unreadable width must mean "do not resize" too.
    let too_wide = |most: &u32| width_of(picture).is_some_and(|width| width > *most);
    let width = asked.width.filter(too_wide);
    cwebp(picture.path, out, Webp { width, ..asked }) || ffmpeg_webp(picture, out, asked)
}

pub(super) fn cwebp(src: &Path, out: &Path, asked: Webp) -> bool {
    let mut cwebp = Command::new("cwebp");
    cwebp.args(["-quiet", "-q", asked.quality, "-m", asked.effort]);
    if let Some(width) = asked.width {
        cwebp.args(["-resize", &width.to_string(), "0"]);
    }
    succeeds(cwebp.arg(src).arg("-o").arg(out))
}

fn ffmpeg_webp(picture: Picture<'_>, out: &Path, asked: Webp) -> bool {
    let shrink = asked.width.map(shrink_to);
    let mut how = vec!["-c:v", "libwebp", "-q:v", asked.quality];
    how.extend(["-compression_level", asked.effort]);
    how.extend(shrink.iter().flat_map(|shrink| ["-vf", shrink]));
    still(picture, &how, out)
}

pub(super) fn shrink_to(width: u32) -> String {
    format!("scale='min(iw,{width})':-2:flags=lanczos")
}

pub(super) fn still(picture: Picture<'_>, how: &[&str], out: &Path) -> bool {
    succeeds(
        Command::new("ffmpeg")
            .args(["-y", "-loglevel", "error", "-threads", "1"])
            .args(input::file_as(picture.format, picture.path))
            .args(how)
            .args(["-frames:v", "1"])
            .arg(out),
    )
}

fn succeeds(command: &mut Command) -> bool {
    command.status().is_ok_and(|status| status.success())
}

pub(super) fn width_of(picture: Picture<'_>) -> Option<u32> {
    super::webp_header::width_of(picture.path).or_else(|| ffprobe_width(picture))
}

fn ffprobe_width(src: Picture<'_>) -> Option<u32> {
    let out = Command::new("ffprobe")
        .args([
            "-v",
            "error",
            "-select_streams",
            "v:0",
            "-show_entries",
            "stream=width",
            "-of",
            "csv=p=0",
        ])
        .args(input::file_as(src.format, src.path))
        .output()
        .ok()?;
    String::from_utf8_lossy(&out.stdout)
        .trim()
        .split(',')
        .next()?
        .parse()
        .ok()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ffmpeg_encodes_at_the_quality_it_is_asked_for() {
        let dir = kroma_testing::temp_dir("image-quality");
        let src = dir.path().join("src.png");
        let low = dir.path().join("low.webp");
        let high = dir.path().join("high.webp");
        let drawn = Command::new("ffmpeg")
            .args(["-y", "-loglevel", "error"])
            .args(input::generated("testsrc2=size=320x180:rate=1"))
            .args(["-frames:v", "1"])
            .arg(&src)
            .status();
        let encode = |quality, out: &Path| {
            let asked = Webp {
                quality,
                ..Webp::POSTER
            };
            ffmpeg_webp(Picture::at(&src), out, asked)
        };
        if !matches!(drawn, Ok(s) if s.success()) || !encode("20", &low) {
            return;
        }

        assert!(encode("90", &high));

        let size = |p: &Path| std::fs::metadata(p).unwrap().len();
        assert!(size(&high) > size(&low));
    }
}
