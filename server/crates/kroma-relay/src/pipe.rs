use std::io;
use std::os::fd::OwnedFd;
use std::sync::{Mutex, PoisonError};

use rustix::pipe::{fcntl_setpipe_size, pipe_with, splice, PipeFlags, SpliceFlags};
use tokio::io::Interest;
use tokio::net::TcpStream;

/// The most one turn moves, and what a pipe is asked to hold.
pub(crate) const HOLDS: usize = 256 * 1024;
const KEPT: usize = 256;

static IDLE: Mutex<Vec<Pipe>> = Mutex::new(Vec::new());

/// A pipe bytes rest in between two sockets. They stay in the kernel's pages:
/// this process never sees them. Dropped with bytes still inside, it closes.
pub(crate) struct Pipe {
    out: OwnedFd,
    into: OwnedFd,
    holding: usize,
}

impl Pipe {
    /// An empty pipe, one of those handed back when there is one.
    pub(crate) fn take() -> io::Result<Self> {
        let idle = IDLE.lock().unwrap_or_else(PoisonError::into_inner).pop();
        idle.map_or_else(Self::new, Ok)
    }

    fn new() -> io::Result<Self> {
        let (out, into) = pipe_with(PipeFlags::NONBLOCK | PipeFlags::CLOEXEC)?;
        let _ = fcntl_setpipe_size(&into, HOLDS);
        Ok(Self {
            out,
            into,
            holding: 0,
        })
    }

    /// Hands the pipe back, for the next connection that has bytes to move.
    pub(crate) fn give_back(self) {
        let mut idle = IDLE.lock().unwrap_or_else(PoisonError::into_inner);
        if self.holding == 0 && idle.len() < KEPT {
            idle.push(self);
        }
    }

    /// Takes in what `from` has ready, without waiting. 0 when it said it
    /// would send no more.
    pub(crate) fn fill(&mut self, from: &TcpStream) -> io::Result<usize> {
        let took = from.try_io(Interest::READABLE, || {
            Ok(splice(from, None, &self.into, None, HOLDS, moving())?)
        })?;
        self.holding += took;
        Ok(took)
    }

    /// Lets everything out into `to`, waiting for it to take the bytes.
    pub(crate) async fn drain(&mut self, to: &TcpStream) -> io::Result<()> {
        while self.holding > 0 {
            let left = self.holding;
            self.holding -= to
                .async_io(Interest::WRITABLE, || {
                    Ok(splice(&self.out, None, to, None, left, moving())?)
                })
                .await?;
        }
        Ok(())
    }
}

fn moving() -> SpliceFlags {
    SpliceFlags::MOVE | SpliceFlags::NONBLOCK
}
