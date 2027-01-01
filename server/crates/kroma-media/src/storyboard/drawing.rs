use kroma_module_wire::VideoStream;

use super::{TILE_H, TILE_W};
use crate::preview::TO_SDR;

const WHOLE_W: u32 = 640;

/// What each picture grabbed from a film is written as.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Drawing {
    /// A cell of the sheet: [`TILE_W`] by [`TILE_H`], cut to fill it, a PNG.
    Tile,
    /// The whole picture, made small, a JPEG.
    Whole,
    /// [`Self::Whole`] of a film in high dynamic range, in ordinary light.
    WholeInSdr,
}

impl Drawing {
    /// The whole picture of a film whose video is `video`.
    pub fn whole(video: Option<&VideoStream>) -> Self {
        match video {
            Some(video) if video.hdr => Self::WholeInSdr,
            _ => Self::Whole,
        }
    }

    /// The name of picture `index` in the scratch folder.
    pub fn name_of(self, index: u32) -> String {
        format!("px_{index:04}.{}", self.extension())
    }

    pub(super) fn pattern(self) -> String {
        format!("px_%04d.{}", self.extension())
    }

    fn extension(self) -> &'static str {
        match self {
            Self::Tile => "png",
            Self::Whole | Self::WholeInSdr => "jpg",
        }
    }

    pub(super) fn args(self) -> Vec<String> {
        let whole = format!("scale='min({WHOLE_W},iw)':-2");
        let args = match self {
            // A ten bit source writes 16 bits a channel, and ffmpeg 8.1 laid a grid of
            // those out as a black sheet.
            Self::Tile => ["-vf", &filled(), "-pix_fmt", "rgb24", "-y"].map(str::to_owned),
            Self::Whole => jpeg(whole),
            Self::WholeInSdr => jpeg(whole + TO_SDR),
        };
        args.into()
    }
}

fn filled() -> String {
    format!("scale={TILE_W}:{TILE_H}:force_original_aspect_ratio=increase,crop={TILE_W}:{TILE_H}")
}

fn jpeg(scale: String) -> [String; 5] {
    ["-vf", &format!("{scale},format=yuvj420p"), "-q:v", "3", "-y"].map(str::to_owned)
}

#[cfg(test)]
mod tests;
