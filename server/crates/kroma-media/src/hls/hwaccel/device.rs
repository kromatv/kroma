//! What one encoder has to say for itself.
//!
//! Everything that differs between two encoders is answered here, by the
//! encoder, in its own file under `devices/`. The command builder and the probe
//! ask these questions and never name an encoder, so supporting new hardware is
//! one implementation of [`Device`] and one place in `devices::BY_TRUST`.

use super::super::software::Effort;

/// Where the source is decoded.
pub(in super::super) enum Decode {
    /// By ffmpeg's own decoders, with the flags the effort tier asks for.
    Cpu,
    /// On the device, with these args before `-i`.
    Device(Vec<&'static str>),
}

/// Where the picture is fitted into its box.
pub(in super::super) enum Scale {
    /// In system memory, where the encoder's own `-pix_fmt` drops the depth.
    Cpu,
    /// In the device's memory, by `filter`, which hands over `format`.
    Device {
        filter: &'static str,
        format: &'static str,
    },
}

/// The filter that hands a picture in system memory to an Intel or AMD chip.
pub(in super::super) const UPLOAD: &str = "format=nv12,hwupload";

pub(in super::super) trait Device: Sync {
    /// The name in a log line, an admin field and `KROMA_HWACCEL`.
    fn label(&self) -> &'static str;

    /// The ffmpeg encoder, as `-encoders` lists it.
    fn encoder(&self) -> &'static str;

    /// Its H.265 encoder, where it can have one.
    fn hevc_encoder(&self) -> Option<&'static str> {
        None
    }

    /// The args that follow `-c:v <encoder>`.
    fn rate_control(&self, effort: Effort) -> &'static [&'static str];

    /// What it needs beside `-b:v` to hold a picture to a bitrate, at the speed
    /// of someone who waits for it.
    fn bitrate_args(&self) -> &'static [&'static str] {
        &[]
    }

    /// The args that hold a picture to one quality on the part of the chip that does
    /// nothing but encode, where there may be one. `-qp` goes with them. The first
    /// picture of a group has the same quality whatever that is: what a decoder is
    /// told beforehand then is the same too.
    fn spare_args(&self) -> Option<&'static [&'static str]> {
        None
    }

    fn decode(&self) -> Decode {
        Decode::Cpu
    }

    fn scale(&self) -> Scale {
        Scale::Cpu
    }

    /// The filter that hands it a picture decoded by the CPU, or None where it
    /// takes one as it is.
    fn upload(&self) -> Option<&'static str> {
        None
    }

    /// The largest picture the encoder takes, or None where no source reaches
    /// its limit.
    fn ceiling(&self) -> Option<(u32, u32)> {
        None
    }

    /// Whether this operating system can have the device at all.
    fn runs_here(&self) -> bool {
        true
    }

    /// Whether this user can open what the device lives behind. The error is
    /// the sentence an operator acts on.
    fn reachable(&self) -> Result<(), String> {
        Ok(())
    }

    /// What an encode whose source the CPU decodes needs before its input, the
    /// test encode first.
    fn probe_input_args(&self) -> Vec<String> {
        Vec::new()
    }

    /// What the test encode needs after `-c:v <encoder>`.
    fn probe_output_args(&self) -> &'static [&'static str] {
        &[]
    }
}
