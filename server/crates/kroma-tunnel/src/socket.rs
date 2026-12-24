use std::io;
use std::time::Duration;

use socket2::{SockRef, TcpKeepalive};
use tokio::net::TcpStream;

const QUIET: Duration = Duration::from_secs(45);
const BETWEEN: Duration = Duration::from_secs(10);
const TRIES: u32 = 3;
#[cfg(target_os = "linux")]
const MOST_WAITING: u32 = 128 * 1024;

/// Sends every byte at once, and has the system close a quiet connection whose
/// other side is gone, within 75 seconds. The probes also keep a home router
/// from forgetting it. A visitor who pauses a film still answers them, however
/// long the pause.
///
/// Little of what is written waits in the system for its turn on the line, so
/// an answer asked for during a film goes out after the next piece of it rather
/// than after seconds of film already written.
pub fn tune(stream: &TcpStream) -> io::Result<()> {
    stream.set_nodelay(true)?;
    let probes = TcpKeepalive::new()
        .with_time(QUIET)
        .with_interval(BETWEEN)
        .with_retries(TRIES);
    let socket = SockRef::from(stream);
    keep_little_waiting(&socket)?;
    socket.set_tcp_keepalive(&probes)
}

#[cfg(target_os = "linux")]
fn keep_little_waiting(socket: &SockRef<'_>) -> io::Result<()> {
    socket.set_tcp_notsent_lowat(MOST_WAITING)
}

#[cfg(not(target_os = "linux"))]
fn keep_little_waiting(_: &SockRef<'_>) -> io::Result<()> {
    Ok(())
}

#[cfg(test)]
#[allow(
    clippy::disallowed_methods,
    reason = "connects to a listener of its own"
)]
mod tests {
    use super::*;
    use tokio::net::TcpListener;

    async fn two_ends() -> (TcpStream, TcpStream) {
        let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let near = TcpStream::connect(listener.local_addr().unwrap())
            .await
            .unwrap();
        (near, listener.accept().await.unwrap().0)
    }

    #[tokio::test]
    async fn a_tuned_connection_waits_for_nothing_and_probes_a_quiet_peer() {
        let (stream, _peer) = two_ends().await;

        tune(&stream).unwrap();

        let socket = SockRef::from(&stream);
        assert!(stream.nodelay().unwrap());
        assert!(socket.keepalive().unwrap());
        assert_eq!(socket.tcp_keepalive_time().unwrap(), QUIET);
    }

    #[cfg(target_os = "linux")]
    #[tokio::test]
    async fn a_tuned_connection_takes_little_that_the_line_cannot_carry_yet() {
        let taken = |stream: &TcpStream| {
            let film = vec![0; 64 * 1024];
            std::iter::from_fn(|| stream.try_write(&film).ok()).sum::<usize>()
        };
        let (plain, _peer) = two_ends().await;
        let (tuned, _other) = two_ends().await;
        plain.writable().await.unwrap();
        tuned.writable().await.unwrap();
        tune(&tuned).unwrap();

        let (before, now) = (taken(&plain), taken(&tuned));

        assert!(now * 4 < before, "{now} of {before} bytes");
    }
}
