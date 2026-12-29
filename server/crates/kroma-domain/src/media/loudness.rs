//! The EBU R128 loudness measurement of an item's default audio track.

use serde::{Deserialize, Serialize};

/// Outcome of the EBU R128 loudness analysis of an audio track.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum AudioVerdict {
    Ok,
    HighDynamics,
    QuietDialog,
}

/// EBU R128 loudness measurement of an item's default audio track, produced by
/// the `pipeline.loudness` stage.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AudioAnalysis {
    #[serde(rename = "lufsI")]
    pub lufs_i: f64,
    // Loudness range (LU); > ~15 is the classic "quiet dialogue, loud
    // explosions" mix.
    pub lra: f64,
    #[serde(rename = "truePeak")]
    pub true_peak: f64,
    // Centre-channel loudness (LUFS), measured for 5.1+ tracks only.
    #[serde(
        rename = "dialogLufs",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    pub dialog_lufs: Option<f64>,
    pub verdict: AudioVerdict,
}

impl AudioAnalysis {
    /// How loud its speech is, in LUFS: what its middle channel measured, or all of
    /// it where that one is as good as empty. `None` for a silent track.
    pub fn speech(&self) -> Option<f64> {
        const EMPTY: f64 = 15.0;
        const SILENT: f64 = -69.0;
        let middle = self.dialog_lufs.filter(|middle| self.lufs_i - middle < EMPTY);
        Some(middle.unwrap_or(self.lufs_i)).filter(|speech| *speech > SILENT)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn measured(all: f64, middle: Option<f64>) -> AudioAnalysis {
        AudioAnalysis {
            lufs_i: all,
            lra: 10.0,
            true_peak: -1.0,
            dialog_lufs: middle,
            verdict: AudioVerdict::Ok,
        }
    }

    #[test]
    fn speech_is_as_loud_as_the_middle_channel_unless_it_is_empty() {
        for (all, middle, speech) in [
            (-22.0, Some(-26.0), Some(-26.0)),
            (-22.0, None, Some(-22.0)),
            (-22.0, Some(-70.0), Some(-22.0)),
            (-70.0, Some(-70.0), None),
        ] {
            assert_eq!(measured(all, middle).speech(), speech, "{all} {middle:?}");
        }
    }
}
