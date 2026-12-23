use serde::{Deserialize, Serialize};

use crate::{AudioCodec, Codec, Facts, HdrFormat, IndexerFlag, ReleaseType, Res, Source};

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Condition {
    #[serde(default)]
    pub negate: bool,
    #[serde(default)]
    pub required: bool,
    #[serde(flatten)]
    pub spec: Spec,
}

/// What one condition tests. `language` takes a tag (`fr`, `fr-CA`) or
/// `original`, the title's own language; `year` and `size` bound an open range
/// when one end is left out.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "camelCase")]
pub enum Spec {
    ReleaseTitle {
        pattern: String,
    },
    ReleaseGroup {
        pattern: String,
    },
    Edition {
        pattern: String,
    },
    Language {
        value: String,
    },
    Subtitle {
        value: String,
    },
    Source {
        value: Source,
    },
    Resolution {
        value: Res,
    },
    VideoCodec {
        value: Codec,
    },
    Hdr {
        value: Option<HdrFormat>,
    },
    #[serde(rename_all = "camelCase")]
    Audio {
        codec: Option<AudioCodec>,
        min_channels: Option<u32>,
    },
    #[serde(rename_all = "camelCase")]
    Size {
        min_gb: Option<f64>,
        max_gb: Option<f64>,
    },
    IndexerFlag {
        value: IndexerFlag,
    },
    ReleaseType {
        value: ReleaseType,
    },
    Year {
        min: Option<u32>,
        max: Option<u32>,
    },
}

const GIB: f64 = 1_073_741_824.0;

pub(crate) fn spec_holds(spec: &Spec, facts: &Facts) -> bool {
    match spec {
        Spec::Source { .. }
        | Spec::Resolution { .. }
        | Spec::VideoCodec { .. }
        | Spec::IndexerFlag { .. }
        | Spec::ReleaseType { .. } => names_a_fact(spec, facts),
        Spec::Hdr { value } => holds_hdr(*value, &facts.hdr),
        Spec::Audio {
            codec,
            min_channels,
        } => facts.audio.iter().any(|track| {
            codec.is_none_or(|codec| track.codec == Some(codec))
                && min_channels.is_none_or(|min| track.channels.is_some_and(|c| c >= min))
        }),
        Spec::Size { min_gb, max_gb } => facts
            .size_bytes
            .is_some_and(|bytes| within(bytes as f64 / GIB, *min_gb, *max_gb)),
        Spec::Year { min, max } => facts.year.is_some_and(|year| within(year, *min, *max)),
        Spec::ReleaseTitle { .. }
        | Spec::ReleaseGroup { .. }
        | Spec::Edition { .. }
        | Spec::Language { .. }
        | Spec::Subtitle { .. } => false,
    }
}

fn names_a_fact(spec: &Spec, facts: &Facts) -> bool {
    match spec {
        Spec::Source { value } => facts.source == Some(*value),
        Spec::Resolution { value } => facts.resolution == Some(*value),
        Spec::VideoCodec { value } => facts.codec == Some(*value),
        Spec::IndexerFlag { value } => facts.flags.contains(value),
        Spec::ReleaseType { value } => facts.release_type == Some(*value),
        _ => false,
    }
}

fn holds_hdr(wanted: Option<HdrFormat>, held: &[HdrFormat]) -> bool {
    match wanted {
        Some(format) => held.contains(&format),
        None => !held.is_empty(),
    }
}

fn within<T: PartialOrd>(value: T, min: Option<T>, max: Option<T>) -> bool {
    min.is_none_or(|min| value >= min) && max.is_none_or(|max| value <= max)
}
