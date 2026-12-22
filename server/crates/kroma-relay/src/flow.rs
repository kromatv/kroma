use std::ffi::c_int;
use std::io;
use std::os::fd::AsRawFd;
use std::time::Duration;

use tokio::net::TcpStream;
use tokio::time::timeout;

use crate::pipe::{Pipe, Taken};

const A_LITTLE: usize = 4 * 1024;
const A_STREAM: usize = 16 * 1024;
const A_LOT: c_int = 64 * 1024;
const A_REST: Duration = Duration::from_millis(4);

/// What one side of a visit sends. Bytes that come now and then are taken as
/// they come. Once they stream, they are left to gather, because waking up for
/// each packet costs more than moving it.
pub(crate) struct Flow<'a> {
    from: &'a TcpStream,
    streamed: usize,
    gathers: bool,
}

enum Woken {
    ByBytes,
    ByTheClock,
}

impl<'a> Flow<'a> {
    pub(crate) fn of(from: &'a TcpStream) -> Self {
        Self {
            from,
            streamed: 0,
            gathers: false,
        }
    }

    /// A pipe with what came next, or `None` once this side sends no more.
    pub(crate) async fn next(&mut self) -> io::Result<Option<Pipe>> {
        loop {
            let (taken, pipe) = self.take().await?;
            match taken {
                Taken::WhatWasReady => return Ok(Some(pipe)),
                Taken::Nothing => pipe.give_back(),
                Taken::TheLast => return Ok(None),
            }
        }
    }

    async fn take(&mut self) -> io::Result<(Taken, Pipe)> {
        let woken = self.woken().await?;
        let mut pipe = Pipe::take()?;
        let taken = match woken {
            Woken::ByBytes => pipe.fill(self.from),
            Woken::ByTheClock => pipe.fill_unannounced(self.from),
        }?;
        self.pace(&woken, pipe.holding())?;
        Ok((taken, pipe))
    }

    async fn woken(&self) -> io::Result<Woken> {
        let ready = self.from.readable();
        if !self.gathers {
            return ready.await.map(|()| Woken::ByBytes);
        }
        match timeout(A_REST, ready).await {
            Ok(ready) => ready.map(|()| Woken::ByBytes),
            Err(_) => Ok(Woken::ByTheClock),
        }
    }

    fn pace(&mut self, woken: &Woken, bytes: usize) -> io::Result<()> {
        self.streamed += bytes;
        match woken {
            Woken::ByTheClock if bytes < A_LITTLE => {
                self.streamed = 0;
                self.gathers = false;
                wake_at(self.from, 1)
            }
            Woken::ByBytes if !self.gathers && self.streamed >= A_STREAM => {
                self.gathers = true;
                wake_at(self.from, A_LOT)
            }
            _ => Ok(()),
        }
    }
}

fn wake_at(stream: &TcpStream, bytes: c_int) -> io::Result<()> {
    // SAFETY: the socket belongs to `stream` and the value to this function,
    // both outlive the call, and the length is the value's own.
    let set = unsafe {
        libc::setsockopt(
            stream.as_raw_fd(),
            libc::SOL_SOCKET,
            libc::SO_RCVLOWAT,
            (&raw const bytes).cast(),
            size_of::<c_int>() as libc::socklen_t,
        )
    };
    if set == 0 {
        Ok(())
    } else {
        Err(io::Error::last_os_error())
    }
}

#[cfg(test)]
#[allow(
    clippy::disallowed_methods,
    reason = "connects to a listener of its own"
)]
mod tests {
    use tokio::io::AsyncWriteExt;
    use tokio::net::TcpListener;

    use super::*;

    const AT_ONCE: Duration = Duration::from_millis(1);
    const A_WHILE: Duration = Duration::from_millis(100);

    async fn sides() -> (TcpStream, TcpStream) {
        let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let at = listener.local_addr().unwrap();
        let sender = TcpStream::connect(at).await.unwrap();
        (sender, listener.accept().await.unwrap().0)
    }

    async fn sent(sender: &mut TcpStream, bytes: usize) {
        sender.write_all(&vec![7; bytes]).await.unwrap();
    }

    async fn taken(flow: &mut Flow<'_>, within: Duration) -> usize {
        let mut bytes = 0;
        while let Ok(next) = timeout(within, flow.next()).await {
            bytes += next.unwrap().expect("a side still open").holding();
        }
        bytes
    }

    async fn wakes_for_one_byte(sender: &mut TcpStream, from: &TcpStream) -> bool {
        sent(sender, 1).await;
        timeout(AT_ONCE, from.readable()).await.is_ok()
    }

    #[tokio::test(start_paused = true)]
    async fn a_stream_is_left_to_gather_and_a_question_is_not() {
        for (bytes, wakes) in [(A_STREAM - 1, true), (A_STREAM, false)] {
            let (mut sender, from) = sides().await;
            let mut flow = Flow::of(&from);
            sent(&mut sender, bytes).await;

            let took = taken(&mut flow, AT_ONCE).await;

            assert_eq!(took, bytes);
            assert_eq!(wakes_for_one_byte(&mut sender, &from).await, wakes, "{bytes}");
            assert_eq!(taken(&mut flow, A_WHILE).await, 1);
        }
    }

    #[tokio::test(start_paused = true)]
    async fn it_gathers_until_a_rest_brings_little() {
        for (bytes, wakes) in [(A_LITTLE - 1, true), (A_LITTLE, false)] {
            let (mut sender, from) = sides().await;
            let mut flow = Flow::of(&from);
            sent(&mut sender, A_STREAM).await;
            taken(&mut flow, AT_ONCE).await;
            sent(&mut sender, bytes).await;

            let gathered = flow.next().await.unwrap().unwrap().holding();

            assert_eq!(gathered, bytes);
            assert_eq!(flow.gathers, !wakes, "{bytes}");
            assert_eq!(wakes_for_one_byte(&mut sender, &from).await, wakes, "{bytes}");
        }
    }

    #[tokio::test(start_paused = true)]
    async fn a_lot_at_once_is_not_kept_waiting() {
        let (mut sender, from) = sides().await;
        let mut flow = Flow::of(&from);
        sent(&mut sender, A_STREAM).await;
        taken(&mut flow, AT_ONCE).await;

        sent(&mut sender, 64 * 1024).await;

        assert!(timeout(AT_ONCE, flow.next()).await.is_ok());
    }

    #[tokio::test(start_paused = true)]
    async fn the_end_is_heard_in_the_middle_of_a_stream() {
        let (mut sender, from) = sides().await;
        let mut flow = Flow::of(&from);
        sent(&mut sender, A_STREAM).await;
        taken(&mut flow, AT_ONCE).await;

        sender.shutdown().await.unwrap();

        assert!(flow.next().await.unwrap().is_none());
    }
}
