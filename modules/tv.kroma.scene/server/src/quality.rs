use serde::{Deserialize, Serialize};

use crate::{Res, Source};

macro_rules! qualities {
    ($($name:ident: $id:literal, $source:expr, $resolution:expr;)+) => {
        /// The fixed quality vocabulary: a source at a resolution. Fixed so two
        /// profiles rank the same names; what a profile chooses is their order.
        #[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
        pub enum Quality {
            $(#[serde(rename = $id)] $name,)+
        }

        impl Quality {
            pub const ALL: &[Quality] = &[$(Quality::$name,)+];

            /// The spelling the wire and the profile editor use (`webdl-1080p`).
            pub fn id(self) -> &'static str {
                match self {
                    $(Quality::$name => $id,)+
                }
            }

            pub fn source(self) -> Option<Source> {
                match self {
                    $(Quality::$name => $source,)+
                }
            }

            pub fn resolution(self) -> Option<Res> {
                match self {
                    $(Quality::$name => $resolution,)+
                }
            }
        }
    };
}

qualities! {
    Unknown: "unknown", None, None;
    Cam: "cam", Some(Source::Cam), None;
    UnknownSd: "unknown-sd", None, Some(Res::Sd);
    Sdtv: "sdtv", Some(Source::Hdtv), Some(Res::Sd);
    WebRipSd: "webrip-sd", Some(Source::WebRip), Some(Res::Sd);
    WebDlSd: "webdl-sd", Some(Source::WebDl), Some(Res::Sd);
    Dvd: "dvd", Some(Source::Dvd), Some(Res::Sd);
    BluraySd: "bluray-sd", Some(Source::BluRay), Some(Res::Sd);
    Unknown720: "unknown-720p", None, Some(Res::R720);
    Hdtv720: "hdtv-720p", Some(Source::Hdtv), Some(Res::R720);
    WebRip720: "webrip-720p", Some(Source::WebRip), Some(Res::R720);
    WebDl720: "webdl-720p", Some(Source::WebDl), Some(Res::R720);
    Bluray720: "bluray-720p", Some(Source::BluRay), Some(Res::R720);
    Unknown1080: "unknown-1080p", None, Some(Res::R1080);
    Hdtv1080: "hdtv-1080p", Some(Source::Hdtv), Some(Res::R1080);
    WebRip1080: "webrip-1080p", Some(Source::WebRip), Some(Res::R1080);
    WebDl1080: "webdl-1080p", Some(Source::WebDl), Some(Res::R1080);
    Bluray1080: "bluray-1080p", Some(Source::BluRay), Some(Res::R1080);
    Remux1080: "remux-1080p", Some(Source::Remux), Some(Res::R1080);
    Unknown2160: "unknown-2160p", None, Some(Res::R2160);
    Hdtv2160: "hdtv-2160p", Some(Source::Hdtv), Some(Res::R2160);
    WebRip2160: "webrip-2160p", Some(Source::WebRip), Some(Res::R2160);
    WebDl2160: "webdl-2160p", Some(Source::WebDl), Some(Res::R2160);
    Bluray2160: "bluray-2160p", Some(Source::BluRay), Some(Res::R2160);
    Remux2160: "remux-2160p", Some(Source::Remux), Some(Res::R2160);
}

impl Quality {
    /// The quality a source and a resolution make. A cam is a cam at any
    /// resolution, a DVD is always SD, and a remux below 1080p is a Blu-ray.
    pub fn of(source: Option<Source>, resolution: Option<Res>) -> Quality {
        let made = match (source, resolution) {
            (Some(Source::Cam), _) => (source, None),
            (Some(Source::Dvd), _) => (source, Some(Res::Sd)),
            (Some(Source::Remux), None) => (source, Some(Res::R1080)),
            (Some(Source::Remux), Some(Res::Sd | Res::R720)) => (Some(Source::BluRay), resolution),
            (Some(_), None) => (source, Some(Res::Sd)),
            _ => (source, resolution),
        };
        Quality::ALL
            .iter()
            .copied()
            .find(|quality| (quality.source(), quality.resolution()) == made)
            .unwrap_or(Quality::Unknown)
    }
}

impl Res {
    /// The tier a decoded picture of `width` x `height` belongs to. Width
    /// decides first, so a 1920x800 scope film is 1080p.
    pub fn from_dimensions(width: Option<u32>, height: Option<u32>) -> Option<Res> {
        let (w, h) = (width.unwrap_or(0), height.unwrap_or(0));
        if w == 0 && h == 0 {
            return None;
        }
        Some(match (w, h) {
            (3200.., _) | (_, 2000..) => Res::R2160,
            (1800.., _) | (_, 1000..) => Res::R1080,
            (1200.., _) | (_, 700..) => Res::R720,
            _ => Res::Sd,
        })
    }
}
