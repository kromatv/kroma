//! The cancellable, stderr-capturing ffmpeg runner shared by the media stages
//! (storyboard render + subtitle extraction). A sync stand-in for
//! `tokio::time::timeout`, since generation/extraction run on blocking threads.
//!
//! Every pass draws one slot from the process-wide [`crate::ffmpeg_gate`]
//! budget so the tile fan-out, montage, jpeg and subtitle demux never
//! oversubscribe the box.

use std::fmt;
use std::io::Read;
use std::process::{Child, ChildStdin, ChildStdout, Command, ExitStatus, Stdio};
use std::thread::JoinHandle;
use std::time::{Duration, Instant};

use crate::ffmpeg_gate::Footprint;
use crate::hls::process;
use turn::Turn;

mod turn;

/// A cheap "should I stop?" poll threaded through a pass so cancelling the work
/// behind it interrupts ffmpeg at the next tick. `Sync`, so a scoped pool can
/// share the one closure.
pub type Cancel<'a> = &'a (dyn Fn() -> bool + Sync);

/// What a pass is given: the time it may take, what it is expected to hold, and
/// the question that calls it off, asked several times a second.
pub struct Terms<'a> {
    pub within: Duration,
    pub need: Footprint,
    pub stop: &'a dyn Fn() -> bool,
}

impl<'a> Terms<'a> {
    /// The terms of a pass that takes the time it needs, until `stop` calls it off.
    pub fn unhurried(need: Footprint, stop: &'a dyn Fn() -> bool) -> Self {
        Self {
            within: Duration::MAX,
            need,
            stop,
        }
    }
}

/// What a pass wrote: its output, and what it said beside it.
#[derive(Debug)]
pub struct Written {
    pub output: Vec<u8>,
    pub said: String,
}

/// Why a pass did not end cleanly.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Broken {
    /// The caller called it off.
    Cancelled,
    /// It ran past the time it was given.
    TimedOut(Duration),
    /// ffmpeg could not start, or said it failed.
    Failed(String),
}

impl fmt::Display for Broken {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Cancelled => f.write_str("cancelled"),
            Self::TimedOut(after) => write!(f, "timed out after {}s", after.as_secs()),
            Self::Failed(reason) => f.write_str(reason),
        }
    }
}

impl std::error::Error for Broken {}

impl From<std::io::Error> for Broken {
    fn from(error: std::io::Error) -> Self {
        Self::Failed(error.to_string())
    }
}

fn failed(what: &str) -> impl Fn(std::io::Error) -> Broken + '_ {
    move |error| Broken::Failed(format!("{what}: {error}"))
}

/// Spawn `cmd`, wait up to `dur` (killing it on timeout), and **capture stderr**
/// so a failure can explain itself. `Ok(())` on a clean exit; `Err(reason)` on a
/// spawn error (ffmpeg missing), a non-zero exit (with the stderr tail), or a
/// timeout.
#[tracing::instrument(level = "trace", skip_all, name = "ffmpeg::run")]
pub fn run_capturing(cmd: Command, dur: Duration) -> Result<(), String> {
    run_capturing_cancellable(cmd, dur, Footprint::LIGHT, &|| false)
}

/// [`run_capturing`] for a pass expected to hold `need`, that also polls `cancel`
/// each tick, killing the child and returning `Err("cancelled")` the moment it
/// flips so a cancelled job/stage stops the in-flight ffmpeg (a tile seek can
/// otherwise hang up to its timeout) instead of waiting out `dur`. A pass still
/// queued for the budget gives up the same way.
#[tracing::instrument(level = "trace", skip_all, name = "ffmpeg::run")]
pub fn run_capturing_cancellable(
    cmd: Command,
    dur: Duration,
    need: Footprint,
    cancel: &dyn Fn() -> bool,
) -> Result<(), String> {
    let terms = Terms {
        within: dur,
        need,
        stop: cancel,
    };
    run_timed(cmd, &terms)
        .map(|_| ())
        .map_err(|broken| broken.to_string())
}

/// Runs `cmd` on `terms`, saying how long the pass itself took, the wait for its
/// slot left out, or why it broke off.
#[tracing::instrument(level = "trace", skip_all, name = "ffmpeg::run")]
pub fn run_timed(mut cmd: Command, terms: &Terms) -> Result<Duration, Broken> {
    cmd.stdin(Stdio::null()).stdout(Stdio::null());
    run(cmd, Turn::kept(terms), |_| {}).map(|ended| ended.took)
}

/// [`run_timed`] for a pass whose result is what it writes on its output or says
/// beside it, rather than a file.
#[tracing::instrument(level = "trace", skip_all, name = "ffmpeg::run")]
pub fn run_read(mut cmd: Command, terms: &Terms) -> Result<Written, Broken> {
    cmd.stdin(Stdio::null());
    read_from(cmd, Turn::kept(terms), |_| {})
}

/// [`run_read`] for a pass someone waits for, which stands still as one of
/// [`run_between_rests`] does.
pub(crate) fn run_read_between_rests(
    mut cmd: Command,
    terms: &Terms,
    rest: &dyn Fn() -> bool,
) -> Result<Vec<u8>, Broken> {
    cmd.stdin(Stdio::null());
    read_from(cmd, Turn::awaited(terms, rest), |_| {}).map(|written| written.output)
}

fn read_from(
    mut cmd: Command,
    turn: Turn,
    started: impl FnOnce(&mut Child),
) -> Result<Written, Broken> {
    cmd.stdout(Stdio::piped());
    let mut output = None;
    let ended = run(cmd, turn, |child| {
        started(child);
        output = child.stdout.take().map(reading);
    })?;
    Ok(Written {
        output: output.map(read).unwrap_or_default(),
        said: ended.said,
    })
}

/// [`run_timed`] for a pass someone waits for, which starts whatever background
/// work runs, and stands still whenever `rest` says so. The time it stood still
/// is not counted.
#[tracing::instrument(level = "trace", skip_all, name = "ffmpeg::run")]
pub fn run_between_rests(
    mut cmd: Command,
    terms: &Terms,
    rest: &dyn Fn() -> bool,
) -> Result<Duration, Broken> {
    cmd.stdin(Stdio::null()).stdout(Stdio::null());
    run(cmd, Turn::awaited(terms, rest), |_| {}).map(|ended| ended.took)
}

/// [`run_timed`] for work nobody waits for: it stands still while a pass somebody
/// does wait for is under way, and that time is not counted.
#[tracing::instrument(level = "trace", skip_all, name = "ffmpeg::run")]
pub(crate) fn run_aside(mut cmd: Command, terms: &Terms) -> Result<Duration, Broken> {
    process::tie(&mut cmd);
    cmd.stdin(Stdio::null()).stdout(Stdio::null());
    run(cmd, Turn::aside(terms), |_| {}).map(|ended| ended.took)
}

/// [`run_timed`] for a pass that reads what `feed` writes to it. One that stops
/// reading ends the writing with an error, which is `feed`'s to pass over.
pub fn run_fed(
    cmd: Command,
    terms: &Terms,
    feed: impl FnOnce(ChildStdin) + Send,
) -> Result<Duration, Broken> {
    fed(cmd, Turn::kept(terms), feed)
}

/// [`run_read`] for an output too long to be held: `hear` reads it as it comes, and
/// what it makes of it is the result of the pass.
pub fn run_heard<T: Send>(
    mut cmd: Command,
    terms: &Terms,
    hear: impl FnOnce(ChildStdout) -> T + Send,
) -> Result<T, Broken> {
    cmd.stdin(Stdio::null()).stdout(Stdio::piped());
    std::thread::scope(|threads| {
        let mut heard = None;
        run(cmd, Turn::kept(terms), |child| {
            let stdout = child.stdout.take();
            heard = stdout.map(|stdout| threads.spawn(move || hear(stdout)));
        })?;
        let heard = heard.and_then(|heard| heard.join().ok());
        heard.ok_or_else(|| Broken::Failed("its output could not be read".to_owned()))
    })
}

/// [`run_fed`] for a pass whose result is what it writes on its output, as with
/// [`run_read`].
pub fn run_through(
    mut cmd: Command,
    terms: &Terms,
    feed: impl FnOnce(ChildStdin) + Send,
) -> Result<Written, Broken> {
    cmd.stdin(Stdio::piped());
    std::thread::scope(|threads| {
        read_from(cmd, Turn::kept(terms), |child| {
            let stdin = child.stdin.take();
            threads.spawn(move || stdin.map(feed));
        })
    })
}

/// [`run_fed`] for a pass someone waits for, which stands still as one of
/// [`run_between_rests`] does.
pub(crate) fn run_fed_between_rests(
    cmd: Command,
    terms: &Terms,
    (rest, feed): (&dyn Fn() -> bool, impl FnOnce(ChildStdin) + Send),
) -> Result<Duration, Broken> {
    fed(cmd, Turn::awaited(terms, rest), feed)
}

fn fed(
    mut cmd: Command,
    turn: Turn,
    feed: impl FnOnce(ChildStdin) + Send,
) -> Result<Duration, Broken> {
    cmd.stdin(Stdio::piped()).stdout(Stdio::null());
    std::thread::scope(|threads| {
        run(cmd, turn, |child| {
            let stdin = child.stdin.take();
            threads.spawn(move || stdin.map(feed));
        })
        .map(|ended| ended.took)
    })
}

struct Ended {
    took: Duration,
    said: String,
}

fn run(
    mut cmd: Command,
    mut turn: Turn,
    started: impl FnOnce(&mut Child),
) -> Result<Ended, Broken> {
    turn.take()?;
    cmd.stderr(Stdio::piped());
    let mut child = cmd
        .spawn()
        .map_err(failed("could not start ffmpeg (is it installed and on PATH?)"))?;
    drop(cmd);
    started(&mut child);
    let stderr = child.stderr.take().map(reading);
    let start = Instant::now();
    let status = ended(&mut child, &mut turn);
    let stderr = stderr.map(read).unwrap_or_default();
    let said = String::from_utf8_lossy(&stderr).into_owned();
    verdict(status?, &said)?;
    Ok(Ended {
        took: start.elapsed().saturating_sub(turn.rested()),
        said,
    })
}

// On a side thread, so a chatty child can never deadlock on a full pipe buffer
// while its end is waited for.
fn reading(mut pipe: impl Read + Send + 'static) -> JoinHandle<Vec<u8>> {
    std::thread::spawn(move || {
        let mut read = Vec::new();
        let _ = pipe.read_to_end(&mut read);
        read
    })
}

fn read(pipe: JoinHandle<Vec<u8>>) -> Vec<u8> {
    pipe.join().unwrap_or_default()
}

fn ended(child: &mut Child, turn: &mut Turn) -> Result<ExitStatus, Broken> {
    let start = Instant::now();
    // Poll with exponential backoff: a sub-second tile seek is noticed in a few
    // ms (a fixed 200 ms sleep would waste up to that per tile, and there are
    // hundreds), while a long montage never busy-spins.
    let mut backoff = Duration::from_millis(2);
    loop {
        if let Some(status) = child.try_wait().map_err(failed("waiting on ffmpeg failed"))? {
            return Ok(status);
        }
        let worked = start.elapsed().saturating_sub(turn.rested());
        if let Some(broken) = called_off(turn.terms, worked) {
            let _ = child.kill();
            let _ = child.wait();
            return Err(broken);
        }
        turn.rest(child);
        std::thread::sleep(backoff);
        backoff = longer(backoff);
    }
}

fn longer(backoff: Duration) -> Duration {
    (backoff * 2).min(Duration::from_millis(100))
}

fn called_off(terms: &Terms, spent: Duration) -> Option<Broken> {
    if (terms.stop)() {
        return Some(Broken::Cancelled);
    }
    (spent >= terms.within).then_some(Broken::TimedOut(terms.within))
}

fn verdict(status: ExitStatus, stderr: &str) -> Result<(), Broken> {
    if status.success() {
        return Ok(());
    }
    let code = status
        .code()
        .map_or_else(|| "killed by signal".to_string(), |c| format!("exit {c}"));
    Err(Broken::Failed(format!("{code}{}", stderr_tail(stderr))))
}

fn stderr_tail(stderr: &str) -> String {
    let cleaned: String = stderr.split_whitespace().collect::<Vec<_>>().join(" ");
    if cleaned.is_empty() {
        return String::new();
    }
    let n = cleaned.chars().count();
    let tail: String = cleaned.chars().skip(n.saturating_sub(300)).collect();
    format!(" ({tail})")
}

#[cfg(test)]
mod tests;
