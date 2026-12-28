use std::sync::OnceLock;

use super::ffmpeg::ffmpeg_output;
use super::naming::contains;

// Multiple of realtime ffmpeg may read at, so concurrent sessions don't
// thrash the mount; above 1.0 so clients can still build a forward buffer.
const READRATE: &str = "2.0";
const BURST_SECONDS: &str = "60";
const AT_ONCE: &str = "1000000000";

/// How a remux is told to read its film: the first minute at once where ffmpeg
/// can, and the rest at twice the speed it plays at.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Pace {
    /// Before ffmpeg 6.1, which has no burst.
    Steady,
    Burst,
    /// ffmpeg 8.0 takes the burst for a delay it makes up at little more than
    /// the rate, and waits as long as the film it was told to skip: a film taken
    /// up an hour in began an hour later. It reads as the others do once told to
    /// make a delay up at once. 8.1 has it right.
    BurstMadeUp,
}

impl Pace {
    /// The pace of the ffmpeg installed, which is asked once per process.
    pub fn of_this_ffmpeg() -> Self {
        static ASKED: OnceLock<Pace> = OnceLock::new();
        *ASKED.get_or_init(|| {
            Self::of(
                &ffmpeg_output(&["-hide_banner", "-h", "full"]),
                &ffmpeg_output(&["-version"]),
            )
        })
    }

    /// [`Self::of_this_ffmpeg`] off the reactor: the first call runs ffmpeg
    /// twice, and a session starts inside a request.
    pub async fn off_the_reactor() -> Self {
        let asked = tokio::task::spawn_blocking(Self::of_this_ffmpeg).await;
        asked.unwrap_or_else(|_| Self::of_this_ffmpeg())
    }

    fn of(options: &[u8], version: &[u8]) -> Self {
        if !contains(options, b"readrate_initial_burst") {
            Self::Steady
        } else if is_8_0(version) {
            Self::BurstMadeUp
        } else {
            Self::Burst
        }
    }

    pub fn args(self) -> &'static [&'static str] {
        const PACED: &[&str] = &[
            "-readrate",
            READRATE,
            "-readrate_initial_burst",
            BURST_SECONDS,
            "-readrate_catchup",
            AT_ONCE,
        ];
        match self {
            Self::Steady => &PACED[..2],
            Self::Burst => &PACED[..4],
            Self::BurstMadeUp => PACED,
        }
    }
}

fn is_8_0(version: &[u8]) -> bool {
    let named = version.strip_prefix(b"ffmpeg version ").unwrap_or_default();
    let number = named.strip_prefix(b"n").unwrap_or(named);
    let rest = number.strip_prefix(b"8.0");
    rest.is_some_and(|rest| !rest.first().is_some_and(u8::is_ascii_digit))
}

#[cfg(test)]
mod tests;
