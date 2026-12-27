//! Which device this host actually has, and why it does not have the others.
//!
//! Listing an encoder proves nothing: `h264_vaapi` appears in every build
//! configured with VAAPI whether or not the box has a driver, a render node, or
//! permission to open one. A device that is present, listed and unusable is
//! indistinguishable from no device at all unless something says so out loud, so
//! every candidate is made to encode three frames before it is believed, and the
//! sentence explaining the outcome is kept for the log and the admin.

use std::sync::{OnceLock, PoisonError, RwLock};
use std::time::Duration;

use crate::input;

use super::super::ffmpeg::ffmpeg_output;
use super::super::naming::contains;
use super::devices::{BY_TRUST, SOFTWARE};
use super::HwAccel;

const VALIDATE_TIMEOUT: Duration = Duration::from_secs(20);
// Three frames of nothing: enough to open the device, allocate its surfaces and
// get a packet back, which is every step that fails when a driver is missing.
const TEST_SOURCE: &str = "color=c=black:s=320x240:r=25";

/// The pipeline the host settled on, and the sentence explaining it. The reason
/// is the whole point: "software" with no explanation is the shape a missing
/// driver, an unreadable render node and a genuinely device-less box all take.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Detection {
    pub accel: HwAccel,
    pub reason: String,
}

// What the host can do, probed once per process because it cannot change while
// it runs. Which of it is used can: that is the operator's choice.
struct Survey {
    usable: Vec<HwAccel>,
    automatic: Detection,
}

static SURVEY: OnceLock<Survey> = OnceLock::new();
static CHOSEN: RwLock<Option<HwAccel>> = RwLock::new(None);

/// The pipeline re-encodes run on. `KROMA_HWACCEL=<label>` decides first, then
/// the encoder an operator chose with [`choose`], then the best one that passed
/// its test encode.
pub fn detect() -> HwAccel {
    detected().accel
}

/// [`detect`] with the sentence that explains it.
pub fn detected() -> Detection {
    if let Some(accel) = env_pin() {
        return held_to(accel);
    }
    let chosen = *CHOSEN.read().unwrap_or_else(PoisonError::into_inner);
    decide(SURVEY.get_or_init(survey_this_host), chosen)
}

fn held_to(accel: HwAccel) -> Detection {
    let reason = format!("pinned by KROMA_HWACCEL={}", accel.label());
    Detection { accel, reason }
}

/// Sets the encoder an operator chose, by its label. Any other word, such as
/// `Auto`, hands the choice back to the probe.
pub fn choose(label: &str) {
    *CHOSEN.write().unwrap_or_else(PoisonError::into_inner) = pinned(label);
}

/// The labels of the hardware encoders that passed their test encode, best
/// first. Empty until the probe has run: this never starts it.
pub fn usable_labels() -> Vec<&'static str> {
    SURVEY.get().map(labels_of).unwrap_or_default()
}

fn labels_of(survey: &Survey) -> Vec<&'static str> {
    survey.usable.iter().map(|accel| accel.label()).collect()
}

/// Whether `KROMA_HWACCEL` decides, which leaves an operator's choice unused.
pub fn pinned_by_env() -> bool {
    env_pin().is_some()
}

/// Probe now rather than on the first frame anyone asks for. The validation
/// encodes shell out, and the alternative is paying for them inside the request
/// that starts a session.
pub fn prime() {
    let d = detected();
    if d.accel.is_device() {
        tracing::info!(accel = d.accel.label(), reason = %d.reason, "video re-encodes run on hardware");
    } else {
        tracing::warn!(reason = %d.reason, "video re-encodes run on the CPU");
    }
}

fn env_pin() -> Option<HwAccel> {
    std::env::var("KROMA_HWACCEL")
        .ok()
        .as_deref()
        .and_then(pinned)
}

fn decide(survey: &Survey, chosen: Option<HwAccel>) -> Detection {
    match chosen {
        None => survey.automatic.clone(),
        Some(accel) if accel == SOFTWARE || survey.usable.contains(&accel) => Detection {
            accel,
            reason: format!("{} is chosen in the settings", accel.label()),
        },
        Some(accel) => Detection {
            accel: survey.automatic.accel,
            reason: format!(
                "{} is chosen in the settings and is not usable here; {}",
                accel.label(),
                survey.automatic.reason
            ),
        },
    }
}

fn survey_this_host() -> Survey {
    survey(&ffmpeg_output(&["-hide_banner", "-encoders"]))
}

fn survey(encoders: &[u8]) -> Survey {
    let listed = candidates(encoders);
    if listed.is_empty() {
        return Survey {
            usable: Vec::new(),
            automatic: Detection {
                accel: SOFTWARE,
                reason: format!(
                    "this ffmpeg build lists no hardware H.264 encoder ({})",
                    known_encoders()
                ),
            },
        };
    }
    let mut passed = Vec::new();
    let mut refused = Vec::new();
    for accel in listed {
        match usable(accel) {
            Ok(()) => passed.push(accel),
            Err(why) => refused.push(format!("{}: {why}", accel.label())),
        }
    }
    Survey {
        automatic: automatic(&passed, &refused),
        usable: passed,
    }
}

fn automatic(usable: &[HwAccel], refused: &[String]) -> Detection {
    match usable.first() {
        Some(&accel) => Detection {
            accel,
            reason: format!("{} encoded a test frame", accel.device().encoder()),
        },
        None => Detection {
            accel: SOFTWARE,
            reason: format!(
                "every listed device refused a test encode ({})",
                refused.join("; ")
            ),
        },
    }
}

fn pinned(label: &str) -> Option<HwAccel> {
    if label == "none" {
        return Some(SOFTWARE);
    }
    BY_TRUST
        .into_iter()
        .chain([SOFTWARE])
        .find(|accel| accel.label() == label)
}

fn known_encoders() -> String {
    let names: Vec<&str> = BY_TRUST.iter().map(|a| a.device().encoder()).collect();
    names.join(", ")
}

fn candidates(encoders: &[u8]) -> Vec<HwAccel> {
    BY_TRUST
        .into_iter()
        .filter(|accel| {
            let device = accel.device();
            device.runs_here() && contains(encoders, device.encoder().as_bytes())
        })
        .collect()
}

fn usable(accel: HwAccel) -> Result<(), String> {
    accel.device().reachable()?;
    crate::ffmpeg_run::run_capturing(test_encode(accel), VALIDATE_TIMEOUT)
}

fn test_encode(accel: HwAccel) -> std::process::Command {
    let device = accel.device();
    let mut cmd = std::process::Command::new("ffmpeg");
    cmd.args(["-v", "error", "-nostdin"])
        .args(device.probe_input_args())
        .args(input::generated(TEST_SOURCE))
        .args(["-frames:v", "3", "-c:v", device.encoder()])
        .args(device.probe_output_args())
        .args(["-f", "null", "-"]);
    cmd
}

#[cfg(test)]
mod tests;
