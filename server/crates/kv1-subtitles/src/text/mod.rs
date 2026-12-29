mod ass;
mod line;
mod styles;
mod subrip;
mod vtt;

use std::borrow::Cow;

use styles::Styles;
pub use vtt::Vtt;

/// How a film writes the lines of a track.
pub enum Script {
    /// SubRip, and plain text.
    SubRip,
    /// WebVTT, which is given as it is.
    WebVtt,
    /// Advanced SubStation Alpha and the format before it.
    Ass(Styles),
}

impl Script {
    /// The one of a track Matroska names `codec`, whose decoder is told `config`
    /// first. `None` for pictures and for what is not read here.
    pub fn of(codec: &str, config: &[u8]) -> Option<Self> {
        match codec {
            "S_TEXT/UTF8" | "S_TEXT/ASCII" => Some(Self::SubRip),
            "S_TEXT/WEBVTT" => Some(Self::WebVtt),
            "S_TEXT/ASS" | "S_TEXT/SSA" | "S_ASS" | "S_SSA" => {
                Some(Self::Ass(Styles::read(&read(config))))
            }
            _ => None,
        }
    }

    /// What one subtitle says, as WebVTT writes it. Empty where it says nothing.
    pub fn said(&self, bytes: &[u8]) -> String {
        let text = read(bytes);
        match self {
            Self::SubRip => subrip::said(&text),
            Self::WebVtt => text.trim().to_owned(),
            Self::Ass(styles) => ass::said(&text, styles),
        }
    }
}

// Text that is not UTF-8, as the format wants it, comes from a tool that kept the
// bytes of an older file, most often a western one.
fn read(bytes: &[u8]) -> Cow<'_, str> {
    let bytes = bytes.split(|byte| *byte == 0).next().unwrap_or_default();
    match std::str::from_utf8(bytes) {
        Ok(text) => Cow::Borrowed(text),
        Err(_) => Cow::Owned(bytes.iter().map(|byte| char::from(*byte)).collect()),
    }
}

#[cfg(test)]
mod tests;
