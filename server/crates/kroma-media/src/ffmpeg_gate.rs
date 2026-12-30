//! A process-wide cap on the heavy ffmpeg passes running at once, by count and
//! by memory.
//!
//! Every CPU-heavy media source (storyboard tiles/montage/jpeg, subtitle
//! extraction, marker fingerprinting, on-demand storyboard scrubbing) draws
//! from one budget here instead of each subsystem sizing its own worker pool
//! blind to the others. The count is live: [`set_capacity`] is called at
//! startup from the `mediaConcurrency` admin setting and again whenever it
//! changes, so an operator can retune it without a restart.
//!
//! Each pass also names its [`Footprint`]. Where the host publishes
//! `/proc/meminfo` (Linux), a pass starts only while the host is not swapping
//! memory back in, and only when its footprint, plus those of the passes
//! already running, fits in `MemAvailable` minus a reserve kept for the rest
//! of the box. Elsewhere the count alone decides.
//!
//! A hand-rolled counting semaphore (Mutex + Condvar): every caller runs on a
//! blocking thread, so a blocking acquire is correct and avoids pulling an
//! async runtime into the leaf process plumbing. A waiter also wakes on a short
//! timer, since memory comes back without anyone signalling it. No caller holds
//! a permit while waiting on another, so the single-budget gate cannot
//! deadlock.
//!
//! [`reserve`] is the other half: work a viewer is waiting on does not draw from
//! the budget, it takes the budget away, because a box that is finishing a
//! storyboard is a box that is not finishing the next segment.

mod footprint;
mod host;
mod io_priority;

use std::sync::{Condvar, Mutex, OnceLock};
use std::time::{Duration, Instant};

use tracing::warn;

pub use footprint::Footprint;

use footprint::MIB;
use host::{Reading, Swap, SwapWatch};

use crate::machine;
use io_priority::Lowered;

struct Gate {
    inner: Mutex<Inner>,
    changed: Condvar,
}

#[derive(Default)]
struct Inner {
    capacity: usize,
    in_use: usize,
    awaited: usize,
    reserved: usize,
    leased_until: Option<Instant>,
    committed: u64,
    swap: SwapWatch,
    warned: Option<Instant>,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Seat {
    Budget,
    Awaited,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Hold {
    Busy,
    Unmeasured,
    Swapping(u64),
    Short { need: u64, room: u64 },
}

// What background work is left while the box is reserved. Not zero: a paused
// library is worse than a slow one, and one pass at a time still finishes.
const RESERVED_FLOOR: usize = 1;
const RECHECK: Duration = Duration::from_millis(250);
const WARN_EVERY: Duration = Duration::from_secs(300);

impl Inner {
    fn is_reserved(&self, now: Instant) -> bool {
        self.reserved > 0 || self.leased_until.is_some_and(|until| now < until)
    }

    fn effective(&self, now: Instant) -> usize {
        if self.is_reserved(now) || self.awaited > 0 {
            RESERVED_FLOOR.min(self.capacity)
        } else {
            self.capacity
        }
    }

    fn fits(&self, need: Footprint, host: Option<Reading>) -> Result<(), Hold> {
        let Some(host) = host else {
            return Ok(());
        };
        match host.swap {
            Swap::Swapping(pages_per_s) => return Err(Hold::Swapping(pages_per_s)),
            Swap::Unmeasured => return Err(Hold::Unmeasured),
            Swap::Calm => {}
        }
        let room = host
            .memory
            .available
            .saturating_sub(host.memory.reserve())
            .saturating_sub(self.committed);
        match need.bytes() <= room {
            true => Ok(()),
            false => Err(Hold::Short {
                need: need.bytes(),
                room,
            }),
        }
    }

    fn try_admit(&mut self, asked: (Seat, Footprint), now: Instant) -> bool {
        let host = host::read(&mut self.swap, now);
        self.admit(asked, host, now)
    }

    fn admit(
        &mut self,
        (seat, need): (Seat, Footprint),
        host: Option<Reading>,
        now: Instant,
    ) -> bool {
        let verdict = if seat == Seat::Awaited || self.in_use < self.effective(now) {
            self.fits(need, host)
        } else {
            Err(Hold::Busy)
        };
        match verdict {
            Ok(()) => {
                *self.taken(seat) += 1;
                self.committed += need.bytes();
                true
            }
            Err(hold) => {
                self.report(hold, now);
                false
            }
        }
    }

    fn taken(&mut self, seat: Seat) -> &mut usize {
        match seat {
            Seat::Budget => &mut self.in_use,
            Seat::Awaited => &mut self.awaited,
        }
    }

    fn give_back(&mut self, (seat, need): (Seat, Footprint)) {
        let taken = self.taken(seat);
        *taken = taken.saturating_sub(1);
        self.committed = self.committed.saturating_sub(need.bytes());
    }

    fn unreserve(&mut self) {
        self.reserved = self.reserved.saturating_sub(1);
    }

    fn lease_until(&mut self, until: Instant) {
        self.leased_until = self.leased_until.max(Some(until));
    }

    fn report(&mut self, hold: Hold, now: Instant) {
        if self
            .warned
            .is_some_and(|at| now.saturating_duration_since(at) < WARN_EVERY)
        {
            return;
        }
        match hold {
            Hold::Busy | Hold::Unmeasured => return,
            Hold::Swapping(pages_per_s) => {
                warn!(%pages_per_s, "media passes wait: the host is swapping memory back in");
            }
            Hold::Short { need, room } => {
                let (need_mib, room_mib) = (need / MIB, room / MIB);
                warn!(%need_mib, %room_mib, "media passes wait: not enough memory free beside the system's reserve");
            }
        }
        self.warned = Some(now);
    }
}

impl Gate {
    fn of(capacity: usize) -> Self {
        let inner = Inner {
            capacity,
            ..Inner::default()
        };
        Self {
            inner: Mutex::new(inner),
            changed: Condvar::new(),
        }
    }

    fn change(&self, change: impl FnOnce(&mut Inner)) {
        change(&mut self.inner.lock().unwrap());
        self.changed.notify_all();
    }

    fn wait(&self, asked: (Seat, Footprint), cancelled: &dyn Fn() -> bool) -> bool {
        let mut inner = self.inner.lock().unwrap();
        while !inner.try_admit(asked, Instant::now()) {
            if cancelled() {
                return false;
            }
            inner = self.changed.wait_timeout(inner, RECHECK).unwrap().0;
        }
        true
    }
}

static GATE: OnceLock<Gate> = OnceLock::new();

/// The budget used before [`set_capacity`] runs (e.g. an on-demand storyboard
/// generated before `AppState::new` seeds the setting) and the fallback when the
/// setting says "auto". `KROMA_FFMPEG_CONCURRENCY` overrides for ops/debugging;
/// otherwise `cores - 1` so the box always keeps a core, floored at 1.
pub fn auto_capacity() -> usize {
    machine::allowed("KROMA_FFMPEG_CONCURRENCY").unwrap_or_else(|| all_but_one(machine::cores()))
}

fn all_but_one(cores: usize) -> usize {
    cores.saturating_sub(1).max(1)
}

/// The ffmpeg budget an operator's `mediaConcurrency` asks for: 1..=32, and
/// `0` or less is [`auto_capacity`].
pub fn capacity_from(setting: i64) -> usize {
    match setting {
        n if n > 0 => n.min(32) as usize,
        _ => auto_capacity(),
    }
}

fn gate() -> &'static Gate {
    GATE.get_or_init(|| Gate::of(auto_capacity()))
}

/// Set the live budget, as [`capacity_from`] reads it. Growing it wakes any blocked waiters so
/// the extra slots are taken up immediately; shrinking it just lets the current
/// passes drain (a permit already granted is never revoked mid-flight).
pub fn set_capacity(permits: usize) {
    gate().change(|inner| inner.capacity = permits);
}

/// Held for the lifetime of one ffmpeg pass; returns its slot and its footprint
/// to the pool on drop (including on panic or an early `?` return), so neither
/// is ever leaked. While it is held, the thread that took it, and every program
/// it starts, reads the disk at the lowest best-effort priority, so a pass
/// yields the disk to requests and playback; the thread's priority comes back
/// when it drops.
pub struct Permit {
    asked: (Seat, Footprint),
    _lowered: Lowered,
}

impl Permit {
    fn once_admitted(asked: (Seat, Footprint), cancel: &dyn Fn() -> bool) -> Option<Self> {
        gate().wait(asked, cancel).then(|| Self::admitted(asked))
    }

    fn admitted(asked: (Seat, Footprint)) -> Self {
        Self {
            asked,
            _lowered: Lowered::now(),
        }
    }
}

impl Drop for Permit {
    fn drop(&mut self) {
        gate().change(|inner| inner.give_back(self.asked));
    }
}

/// Block until a slot is free and the host can hold `need`, then take it. Call
/// right before spawning ffmpeg and keep the returned permit alive (bind it, do
/// not `let _ = `) until the process has exited.
#[must_use]
#[tracing::instrument(level = "trace", skip_all, name = "ffmpeg::wait_for_a_slot")]
pub fn acquire(need: Footprint) -> Permit {
    let asked = (Seat::Budget, need);
    gate().wait(asked, &|| false);
    Permit::admitted(asked)
}

/// [`acquire`] that gives up, answering `None`, the moment `cancel` flips, so a
/// cancelled job is not left queued behind a box short of memory.
#[must_use]
#[tracing::instrument(level = "trace", skip_all, name = "ffmpeg::wait_for_a_slot")]
pub fn acquire_cancellable(need: Footprint, cancel: &dyn Fn() -> bool) -> Option<Permit> {
    Permit::once_admitted((Seat::Budget, need), cancel)
}

/// [`acquire_cancellable`] for a pass someone waits for: it needs the memory and
/// no slot, and background work goes one pass at a time until it is done.
#[must_use]
#[tracing::instrument(level = "trace", skip_all, name = "ffmpeg::wait_for_a_slot")]
pub fn acquire_awaited(need: Footprint, cancel: &dyn Fn() -> bool) -> Option<Permit> {
    Permit::once_admitted((Seat::Awaited, need), cancel)
}

/// Whether this host could ever hold `need`, with nothing else running. Where
/// its memory cannot be read, it is taken to be enough.
pub fn could_hold(need: Footprint) -> bool {
    host::memory().is_none_or(|memory| memory.has_room_for(need.bytes()))
}

/// Starts `cmd`'s program behind everything a viewer waits on: from its first
/// instruction it reads the disk at the lowest best-effort priority and runs at
/// a nice of 10, so a long job nobody watches yields the disk and the CPU to
/// playback.
pub fn behind_playback(cmd: &mut std::process::Command) {
    behind_the_disk(cmd);
    io_priority::last_at_the_cpu(cmd);
}

/// Starts `cmd`'s program at the lowest best-effort disk priority, at the usual
/// CPU priority: what it reads and writes waits for what the server reads.
pub fn behind_the_disk(cmd: &mut std::process::Command) {
    io_priority::last_at_the_disk(cmd);
}

/// Puts the calling thread behind everything a viewer waits on until it ends, as
/// [`behind_playback`] does for a program.
pub(crate) fn come_last() {
    io_priority::this_thread_last();
}

/// Held for as long as something the viewer is waiting on owns the box: the
/// background budget drops to one pass until it is dropped.
///
/// A live software re-encode is the case this exists for. It runs outside the
/// gate (it is not a pass, it is the stream), so nothing stopped a storyboard
/// fan-out from taking `cores - 1` of a four-core NAS while a player waited on
/// the next segment. A permit already granted is never revoked, so the pass in
/// flight finishes and the next one queues.
pub struct Reservation;

impl Drop for Reservation {
    fn drop(&mut self) {
        gate().change(Inner::unreserve);
    }
}

#[must_use]
pub fn reserve() -> Reservation {
    let mut inner = gate().inner.lock().unwrap();
    inner.reserved += 1;
    Reservation
}

/// Whether someone is watching, as [`reserve`] and [`lease`] tell it.
pub fn is_reserved() -> bool {
    gate().inner.lock().unwrap().is_reserved(Instant::now())
}

/// Whether a pass someone waits for is under way ([`acquire_awaited`]).
pub fn is_awaited() -> bool {
    gate().inner.lock().unwrap().awaited > 0
}

/// [`reserve`] for a viewer with no end to hold a [`Reservation`] across, such
/// as a player that beats every few seconds: the background budget drops to one
/// pass for `span` from now. A shorter lease never cuts a longer one short.
pub fn lease(span: Duration) {
    let until = Instant::now() + span;
    gate().inner.lock().unwrap().lease_until(until);
}

#[cfg(test)]
mod tests;
