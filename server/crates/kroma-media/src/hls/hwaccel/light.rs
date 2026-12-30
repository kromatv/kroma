//! A film made light on the video chip: fitted into the box a phone's screen
//! fills, at a bitrate that tells what it will weigh before any of it is made.

use std::collections::HashMap;
use std::process::Command;
use std::sync::{Mutex, OnceLock, PoisonError};
use std::time::Duration;

use super::device::Scale;
use super::{HwAccel, Pipeline, devices};
use crate::ffmpeg_run::run_capturing;
use crate::input;

const BOX: (u32, u32) = (1280, 720);
const PEAK: u64 = 2;
const BUFFER: u64 = 4;
const FULL_HD_PIXELS: u64 = 1920 * 1088;
const FRAMES_BETWEEN_KEYFRAMES: &str = "120";
const TRIAL_SOURCE: &str = "testsrc2=s=1760x720:r=2,fps=24,format=nv12,crop=1280:720:2*n:0";
const TRIAL_FRAMES: &str = "240";
const TRIAL_TIME: Duration = Duration::from_secs(2);

/// What a light picture is encoded in, the lightest first.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
pub enum LightCodec {
    Hevc,
    H264,
}

struct Facts {
    name: &'static str,
    token: &'static str,
    bits_per_second: u64,
}

const HEVC: Facts = Facts {
    name: "hevc",
    token: "light-hevc",
    bits_per_second: 1_300_000,
};
const H264: Facts = Facts {
    name: "h264",
    token: "light-h264",
    bits_per_second: 2_000_000,
};

impl LightCodec {
    const BY_WEIGHT: [Self; 2] = [Self::Hevc, Self::H264];

    /// Its name, as a client lists what it decodes.
    pub fn name(self) -> &'static str {
        self.facts().name
    }

    /// What a second of picture weighs, in bits.
    pub fn bits_per_second(self) -> u64 {
        self.facts().bits_per_second
    }

    fn facts(self) -> &'static Facts {
        if self == Self::Hevc { &HEVC } else { &H264 }
    }

    fn encoder_of(self, accel: HwAccel) -> Option<&'static str> {
        match self {
            Self::Hevc => accel.device().hevc_encoder(),
            Self::H264 => Some(accel.device().encoder()),
        }
    }
}

/// How one film is made light: the chip, the codec and the box.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Light {
    pipeline: Pipeline,
    codec: LightCodec,
    size: (u32, u32),
    is_large: bool,
    is_read_by_the_cpu: bool,
}

impl Light {
    /// How this host makes a `source` picture light for a client that `plays`
    /// what it is asked about, or None where no chip here can. H.265 is chosen
    /// only on a chip that makes ten seconds of it in two, which the first call
    /// finds out: many older ones make H.264 twice as fast.
    pub fn choose(source: (u32, u32), plays: impl Fn(&str) -> bool) -> Option<Self> {
        Self::chosen(
            Pipeline::choose(Some(source), Some(fitted(source))),
            source,
            plays,
        )
    }

    fn chosen(
        pipeline: Pipeline,
        source: (u32, u32),
        plays: impl Fn(&str) -> bool,
    ) -> Option<Self> {
        if !pipeline.accel.is_device() {
            return None;
        }
        let codec = LightCodec::BY_WEIGHT
            .into_iter()
            .find(|codec| plays(codec.name()) && makes(pipeline.accel, *codec))?;
        Some(Self::on(pipeline, codec, source))
    }

    pub(crate) fn on(pipeline: Pipeline, codec: LightCodec, source: (u32, u32)) -> Self {
        Self {
            pipeline,
            codec,
            size: fitted(source),
            is_large: u64::from(source.0) * u64::from(source.1) > FULL_HD_PIXELS,
            is_read_by_the_cpu: !pipeline.accel.decodes_on_the_device(),
        }
    }

    pub fn codec(&self) -> LightCodec {
        self.codec
    }

    /// The same film with its source decoded by the CPU, or None where it is
    /// already.
    pub fn read_by_the_cpu(self) -> Option<Self> {
        (!self.is_read_by_the_cpu).then_some(Self {
            is_read_by_the_cpu: true,
            ..self
        })
    }

    /// What tells its file from the other downloads of the film.
    pub(crate) fn token(&self) -> &'static str {
        self.codec.facts().token
    }

    /// What decides the time it takes: the chip, the codec and whether the source
    /// is above full HD.
    pub(crate) fn kind(&self) -> String {
        let size = if self.is_large { "large" } else { "full-hd" };
        format!(
            "{}-{}-{size}",
            self.pipeline.accel.label(),
            self.codec.name()
        )
    }

    /// The args that go before `-i`.
    pub(crate) fn input_args(&self) -> Vec<String> {
        let Pipeline { accel, effort } = self.pipeline;
        if !self.is_read_by_the_cpu {
            return accel
                .input_args(effort)
                .into_iter()
                .map(str::to_owned)
                .collect();
        }
        let decoder = effort.decoder_args().iter().map(|arg| (*arg).to_owned());
        decoder.chain(accel.device().probe_input_args()).collect()
    }

    /// The filters, after `first` where there is one, and the encoder.
    pub(crate) fn output_args(&self, first: Option<String>) -> Vec<String> {
        let mut args = vec!["-vf".to_owned(), self.filter(first)];
        args.extend(encoder_args(self.pipeline.accel, self.codec));
        if self.reaches_the_encoder_in_memory() {
            args.extend(["-pix_fmt", "yuv420p"].map(str::to_owned));
        }
        if self.codec == LightCodec::Hevc {
            args.extend(["-tag:v", "hvc1"].map(str::to_owned));
        }
        args
    }

    fn filter(&self, first: Option<String>) -> String {
        let Pipeline { accel, effort } = self.pipeline;
        let scaler = if self.is_read_by_the_cpu {
            devices::SOFTWARE
        } else {
            accel
        };
        let upload = accel.device().upload().filter(|_| self.is_read_by_the_cpu);
        let steps = [
            first,
            scaler.video_filter(Some(self.size), effort),
            upload.map(str::to_owned),
        ];
        steps.into_iter().flatten().collect::<Vec<_>>().join(",")
    }

    fn reaches_the_encoder_in_memory(&self) -> bool {
        let device = self.pipeline.accel.device();
        let scales_in_memory = self.is_read_by_the_cpu || matches!(device.scale(), Scale::Cpu);
        scales_in_memory && device.upload().is_none()
    }
}

fn fitted(source: (u32, u32)) -> (u32, u32) {
    (source.0.min(BOX.0), source.1.min(BOX.1))
}

fn encoder_args(accel: HwAccel, codec: LightCodec) -> Vec<String> {
    let encoder = codec
        .encoder_of(accel)
        .unwrap_or(accel.device().encoder());
    let bits = codec.bits_per_second();
    let mut args = vec!["-c:v".to_owned(), encoder.to_owned()];
    args.extend(
        accel
            .device()
            .bitrate_args()
            .iter()
            .map(|arg| (*arg).to_owned()),
    );
    let rates = [
        ("-b:v", bits),
        ("-maxrate", bits * PEAK),
        ("-bufsize", bits * BUFFER),
    ];
    args.extend(
        rates
            .into_iter()
            .flat_map(|(flag, rate)| [flag.to_owned(), rate.to_string()]),
    );
    args.extend(["-g", FRAMES_BETWEEN_KEYFRAMES].map(str::to_owned));
    args
}

// H.264 is what the chip was chosen for, so only H.265 is left to try.
fn makes(accel: HwAccel, codec: LightCodec) -> bool {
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
mod tests;
