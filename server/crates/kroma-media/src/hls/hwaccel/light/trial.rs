//! Whether the chip here makes H.265 fast enough for films to be made light in it.

use std::collections::HashMap;
use std::process::Command;
use std::sync::{Mutex, OnceLock, PoisonError};
use std::time::Duration;

use super::{LightCodec, encoder_args};
use crate::ffmpeg_run::run_capturing;
use crate::hls::hwaccel::HwAccel;
use crate::input;

const TRIAL_SOURCE: &str = "testsrc2=s=1760x720:r=2,fps=24,format=nv12,crop=1280:720:2*n:0";
const TRIAL_FRAMES: &str = "240";
const TRIAL_TIME: Duration = Duration::from_secs(2);

/// Whether films are made light in `codec` here. H.264 is what the chip was chosen
/// for, so only H.265 is left to try.
pub(super) fn makes(accel: HwAccel, codec: LightCodec) -> bool {
    static TRIED: OnceLock<Mutex<HashMap<&str, bool>>> = OnceLock::new();
    if codec == LightCodec::H264 {
        return true;
    }
    let mut tried = TRIED
        .get_or_init(Mutex::default)
        .lock()
        .unwrap_or_else(PoisonError::into_inner);
    *tried
        .entry(accel.label())
        .or_insert_with(|| encodes_hevc(accel))
}

fn encodes_hevc(accel: HwAccel) -> bool {
    let Some(encoder) = accel.device().hevc_encoder() else {
        return false;
    };
    let tested = run_capturing(trial(accel), TRIAL_TIME);
    let refused = tested.err();
    tracing::info!(encoder, ?refused, "whether films are made light in H.265");
    refused.is_none()
}

fn trial(accel: HwAccel) -> Command {
    let device = accel.device();
    let upload = device
        .upload()
        .into_iter()
        .flat_map(|filter| ["-vf", filter]);
    let mut cmd = Command::new("ffmpeg");
    cmd.args(["-v", "error", "-nostdin"])
        .args(device.probe_input_args())
        .args(input::generated(TRIAL_SOURCE))
        .args(["-frames:v", TRIAL_FRAMES])
        .args(upload)
        .args(encoder_args(accel, LightCodec::Hevc))
        .args(["-f", "null", "-"]);
    cmd
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::hls::hwaccel::devices::{NVENC, SOFTWARE, V4L2M2M, VAAPI};

    #[test]
    fn an_encoder_with_no_h265_is_not_asked_for_any() {
        assert!(!encodes_hevc(V4L2M2M));
        assert!(!encodes_hevc(SOFTWARE));
        assert!(makes(V4L2M2M, LightCodec::H264));
    }

    #[test]
    fn a_chip_has_h265_when_it_makes_ten_seconds_of_it_in_two() {
        let encodes = run_capturing(trial(VAAPI), TRIAL_TIME).is_ok();

        assert_eq!(encodes_hevc(VAAPI), encodes);
        assert_eq!(makes(VAAPI, LightCodec::Hevc), encodes);
    }

    #[test]
    fn the_h265_trial_is_ten_seconds_of_a_moving_picture() {
        let mut cmd = Command::new("ffmpeg");
        cmd.args(["-v", "error", "-nostdin"])
            .args(input::generated(TRIAL_SOURCE))
            .args(["-frames:v", TRIAL_FRAMES, "-f", "framemd5", "-"]);

        let printed = String::from_utf8(cmd.output().unwrap().stdout).unwrap();
        let pictures: Vec<&str> = printed
            .lines()
            .filter(|line| !line.starts_with('#'))
            .filter_map(|line| line.rsplit(' ').next())
            .collect();

        assert_eq!(pictures.len(), 240);
        assert!(pictures.windows(2).all(|pair| pair[0] != pair[1]));
    }

    #[test]
    fn the_h265_trial_asks_only_for_filters_the_synology_ffmpeg_has() {
        let built = concat!(
            env!("CARGO_MANIFEST_DIR"),
            "/../../../clients/synology/ffmpeg/configure.args"
        );
        let built = std::fs::read_to_string(built).unwrap();
        let has: Vec<&str> = built
            .lines()
            .filter_map(|line| line.strip_prefix("--enable-filter="))
            .flat_map(|names| names.split(','))
            .collect();

        let missing: Vec<&str> = TRIAL_SOURCE
            .split(',')
            .filter_map(|filter| filter.split('=').next())
            .filter(|name| !has.contains(name))
            .collect();

        assert!(missing.is_empty(), "{missing:?}");
    }

    #[test]
    fn the_h265_trial_goes_to_the_chip_at_the_bitrate_of_a_film() {
        let of = |accel| {
            let cmd = trial(accel);
            let args: Vec<String> = cmd
                .get_args()
                .map(|arg| arg.to_string_lossy().into())
                .collect();
            args.join(" ")
        };

        let intel = of(VAAPI);
        let nvidia = of(NVENC);

        assert!(
            intel.contains(
                "-frames:v 240 -vf format=nv12,hwupload \
                 -c:v hevc_vaapi -compression_level 7 -b:v 1300000"
            ),
            "{intel}"
        );
        assert!(intel.contains("-vaapi_device"), "{intel}");
        assert!(
            nvidia.contains("-frames:v 240 -c:v hevc_nvenc -preset p4 -rc vbr -b:v 1300000"),
            "{nvidia}"
        );
    }
}
