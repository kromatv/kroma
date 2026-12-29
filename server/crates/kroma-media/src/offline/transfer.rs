//! A download made while it is sent, on threads of its own that come last at the
//! disk and at the processor. They stop where the device stops taking, a few
//! parts ahead of it.

use std::io;
use std::ops::Range;
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, Instant};

use axum::body::{Body, Bytes};
use kv1::{Part, Parts, Whole};
use tokio::sync::{mpsc, oneshot};

use super::lock;
use super::store::Store;
use crate::{ByteMeter, ffmpeg_gate, machine, page_cache};

const CHUNK: usize = 256 << 10;
const AHEAD: usize = 1;
const THREADS: usize = 3;
const NOTED_EVERY: Duration = Duration::from_secs(60);

/// A download of a film this process reads.
#[derive(Clone)]
pub(super) struct Transfer {
    pub(super) store: Arc<Store>,
    pub(super) key: String,
    pub(super) film: PathBuf,
    pub(super) whole: Arc<Whole>,
}

impl Transfer {
    /// The bytes in `range` as a response body, metered into `meter`. Nothing is
    /// read before the first of them is asked for.
    pub(super) fn body<M: ByteMeter>(self, range: Range<u64>, meter: M) -> Body {
        let sent = Sent::of(self, range);
        let chunks = futures_util::stream::try_unfold((sent, meter), |(mut sent, meter)| async {
            let Some(chunk) = sent.next_chunk().await? else {
                return Ok::<_, io::Error>(None);
            };
            meter.add(chunk.len() as u64);
            Ok(Some((chunk, (sent, meter))))
        });
        Body::from_stream(chunks)
    }

    // A film that holds more than it said is found out before a byte too many is
    // sent. Its download is told anew.
    fn checked(&self) -> io::Result<()> {
        if self.whole.fits() {
            return Ok(());
        }
        self.store.here.correct(&self.key);
        Err(io::Error::other("the film holds more than it says"))
    }
}

struct Sent {
    transfer: Transfer,
    line: Option<mpsc::Receiver<Message>>,
    from: u64,
    left: u64,
    skip: u64,
    held: Bytes,
}

enum Message {
    /// How many of the bytes that follow come before the first one asked for.
    Skip(u64),
    Part(oneshot::Receiver<Vec<u8>>),
    Broken(io::Error),
}

impl Sent {
    fn of(transfer: Transfer, range: Range<u64>) -> Self {
        Self {
            transfer,
            line: None,
            from: range.start,
            left: range.end.saturating_sub(range.start),
            skip: 0,
            held: Bytes::new(),
        }
    }

    async fn next_chunk(&mut self) -> io::Result<Option<Bytes>> {
        while self.held.is_empty() && self.left > 0 {
            let mut more = self.more().await?;
            let skipped = self.skip.min(more.len() as u64);
            self.skip -= skipped;
            self.held = more.split_off(skipped as usize);
        }
        let len = self.left.min(CHUNK.min(self.held.len()) as u64);
        self.left -= len;
        Ok((len > 0).then(|| self.held.split_to(len as usize)))
    }

    async fn more(&mut self) -> io::Result<Bytes> {
        let (transfer, from) = (&self.transfer, self.from);
        let line = self.line.get_or_insert_with(|| Line::start(transfer, from));
        match line.recv().await {
            Some(Message::Skip(skip)) => self.skip = skip,
            Some(Message::Part(made)) => {
                let made = made.await.map_err(io::Error::other)?;
                return self.transfer.checked().map(|()| made.into());
            }
            Some(Message::Broken(error)) => return Err(error),
            None => return self.transfer.whole.end().map(Bytes::from),
        }
        Ok(Bytes::new())
    }
}

/// What the threads of a transfer share. Each reads the next part of the film in
/// its turn, and makes it while another one reads.
struct Line {
    transfer: Transfer,
    out: mpsc::Sender<Message>,
    turn: Mutex<Turn>,
    _read: page_cache::Releasing,
}

struct Turn {
    parts: Option<Parts>,
    from: Option<u64>,
    noted: Instant,
}

impl Line {
    fn start(transfer: &Transfer, from: u64) -> mpsc::Receiver<Message> {
        let (out, line) = mpsc::channel(AHEAD);
        let shared = Arc::new(Self {
            transfer: transfer.clone(),
            out,
            turn: Mutex::new(Turn { parts: None, from: Some(from), noted: Instant::now() }),
            _read: page_cache::release_while_reading(&transfer.film),
        });
        for _ in 0..threads(&transfer.whole) {
            let shared = shared.clone();
            let _ = thread::Builder::new()
                .name("offline-transfer".to_owned())
                .spawn(move || shared.work());
        }
        line
    }

    fn work(&self) {
        ffmpeg_gate::come_last();
        while let Some((part, place)) = self.next() {
            let _ = place.send(part.made());
        }
    }

    fn next(&self) -> Option<(Part, oneshot::Sender<Vec<u8>>)> {
        let mut turn = lock(&self.turn);
        match self.read(&mut turn) {
            Ok(part) => {
                let part = part?;
                let (place, made) = oneshot::channel();
                self.out.blocking_send(Message::Part(made)).ok()?;
                Some((part, place))
            }
            Err(error) => {
                turn.parts = None;
                self.transfer.store.here.refuse(&self.transfer.key, &error.to_string());
                let _ = self.out.blocking_send(Message::Broken(error));
                None
            }
        }
    }

    fn read(&self, turn: &mut Turn) -> io::Result<Option<Part>> {
        if let Some(from) = turn.from.take() {
            let (parts, skip) = self.transfer.whole.from(from)?;
            turn.parts = Some(parts);
            let _ = self.out.blocking_send(Message::Skip(skip));
        }
        if turn.noted.elapsed() > NOTED_EVERY {
            turn.noted = Instant::now();
            self.transfer.store.here.note(&self.transfer.key);
        }
        turn.parts.as_mut().map_or(Ok(None), Parts::read)
    }
}

impl Drop for Line {
    fn drop(&mut self) {
        self.transfer.store.here.note(&self.transfer.key);
    }
}

// Sound that is only copied keeps one thread waiting on the disk.
fn threads(whole: &Whole) -> usize {
    if whole.makes_sound() { machine::cores().saturating_sub(1).clamp(1, THREADS) } else { 1 }
}

#[cfg(test)]
mod tests;
