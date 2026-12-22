use std::io;
use std::time::Duration;

use socket2::{SockRef, TcpKeepalive};
use tokio::net::TcpStream;

const QUIET: Duration = Duration::from_secs(45);
const BETWEEN: Duration = Duration::from_secs(10);
const TRIES: u32 = 3;

/// Sends every byte at once, and has the system close a quiet connection whose
/// other side is gone, within 75 seconds. The probes also keep a home router
/// from forgetting it. A visitor who pauses a film still answers them, however
/// long the pause.
pub fn tune(stream: &TcpStream) -> io::Result<()> {
    stream.set_nodelay(true)?;
    let probes = TcpKeepalive::new()
        .with_time(QUIET)
        .with_interval(BETWEEN)
        .with_retries(TRIES);
    SockRef::from(stream).set_tcp_keepalive(&probes)
}

#[cfg(test)]
#[allow(
    clippy::disallowed_methods,
    reason = "connects to a listener of its own"
)]
mod tests {
    use super::*;
    use tokio::net::TcpListener;

    #[tokio::test]
    async fn a_tuned_connection_waits_for_nothing_and_probes_a_quiet_peer() {
        let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let stream = TcpStream::connect(listener.local_addr().unwrap())
            .await
            .unwrap();

        tune(&stream).unwrap();

        let socket = SockRef::from(&stream);
        assert!(stream.nodelay().unwrap());
        assert!(socket.keepalive().unwrap());
        assert_eq!(socket.tcp_keepalive_time().unwrap(), QUIET);
    }
}
