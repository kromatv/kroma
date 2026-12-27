use std::pin::Pin;
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};
use std::task::{Context, Poll};

use tokio::io::AsyncWrite;
use wasmtime_wasi::cli::{IsTerminal, StdoutStream};

/// Hears each line a component writes to its stdout or stderr.
pub type LogSink = Arc<dyn Fn(&str) + Send + Sync>;

#[derive(Clone)]
pub(crate) struct LineStream(Lines);

#[derive(Clone)]
struct Lines {
    sink: LogSink,
    pending: Arc<Mutex<Vec<u8>>>,
}

impl LineStream {
    pub(crate) fn new(sink: LogSink) -> Self {
        Self(Lines {
            sink,
            pending: Arc::default(),
        })
    }
}

impl Drop for LineStream {
    fn drop(&mut self) {
        let last = std::mem::take(&mut *self.0.pending());
        if !last.is_empty() {
            self.0.say(&last);
        }
    }
}

impl Lines {
    fn pending(&self) -> MutexGuard<'_, Vec<u8>> {
        self.pending.lock().unwrap_or_else(PoisonError::into_inner)
    }

    fn say(&self, line: &[u8]) {
        (self.sink)(String::from_utf8_lossy(line).trim_end());
    }
}

impl IsTerminal for LineStream {
    fn is_terminal(&self) -> bool {
        false
    }
}

impl StdoutStream for LineStream {
    fn async_stream(&self) -> Box<dyn AsyncWrite + Send + Sync> {
        Box::new(self.0.clone())
    }
}

impl AsyncWrite for Lines {
    fn poll_write(
        self: Pin<&mut Self>,
        _cx: &mut Context<'_>,
        written: &[u8],
    ) -> Poll<std::io::Result<usize>> {
        let mut pending = self.pending();
        pending.extend_from_slice(written);
        while let Some(end) = pending.iter().position(|byte| *byte == b'\n') {
            let line: Vec<u8> = pending.drain(..=end).collect();
            self.say(&line);
        }
        Poll::Ready(Ok(written.len()))
    }

    fn poll_flush(self: Pin<&mut Self>, _cx: &mut Context<'_>) -> Poll<std::io::Result<()>> {
        Poll::Ready(Ok(()))
    }

    fn poll_shutdown(self: Pin<&mut Self>, _cx: &mut Context<'_>) -> Poll<std::io::Result<()>> {
        Poll::Ready(Ok(()))
    }
}

#[cfg(test)]
mod tests;
