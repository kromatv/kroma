//! The calls a running module takes on its socket.

use std::sync::mpsc;
use std::sync::Arc;
use std::time::{Duration, Instant};

use axum::serve::Listener;
use tokio::net::unix::SocketAddr;
use tokio::net::{UnixListener, UnixStream};
use tokio::runtime::Handle;
use tokio::sync::oneshot;
use tokio::task::JoinHandle;

use super::answer::answer;
use super::pool::Pool;

const LAST_WORDS: Duration = Duration::from_millis(50);

pub(crate) struct Calls {
    take_no_more: oneshot::Sender<()>,
    hang_up: oneshot::Sender<()>,
    taking: JoinHandle<()>,
    runtime: Handle,
}

struct Socket {
    listener: UnixListener,
    no_more: oneshot::Receiver<()>,
}

impl Listener for Socket {
    type Io = UnixStream;
    type Addr = SocketAddr;

    async fn accept(&mut self) -> (Self::Io, Self::Addr) {
        tokio::select! {
            taken = Listener::accept(&mut self.listener) => taken,
            _ = &mut self.no_more => std::future::pending().await,
        }
    }

    fn local_addr(&self) -> std::io::Result<Self::Addr> {
        self.listener.local_addr()
    }
}

impl Calls {
    pub(super) fn taken_on(listener: UnixListener, runtime: &Handle, pool: Arc<Pool>) -> Self {
        let app = axum::Router::new().fallback(answer).with_state(pool);
        let (take_no_more, no_more) = oneshot::channel();
        let (hang_up, hung_up) = oneshot::channel::<()>();
        let socket = Socket { listener, no_more };
        let taking = runtime.spawn(async move {
            let until = async {
                let _ = hung_up.await;
            };
            let _ = axum::serve(socket, app).with_graceful_shutdown(until).await;
        });
        Self {
            take_no_more,
            hang_up,
            taking,
            runtime: runtime.clone(),
        }
    }

    /// Takes no more of them, leaves those who had just connected the time to say
    /// what they want, and returns once each one taken is answered or at
    /// `deadline`. Blocking.
    pub(super) fn end_by(self, deadline: Instant) {
        let (last, over) = mpsc::channel();
        drop(self.take_no_more);
        std::thread::sleep(LAST_WORDS);
        drop(self.hang_up);
        self.runtime.spawn(async move {
            let _ = self.taking.await;
            let _ = last.send(());
        });
        let _ = over.recv_timeout(deadline.saturating_duration_since(Instant::now()));
    }
}
