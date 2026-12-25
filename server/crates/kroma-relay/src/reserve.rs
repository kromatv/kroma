use std::ffi::c_int;
use std::io;
use std::time::Duration;

use socket2::SockRef;
use tokio::net::TcpStream;
use tokio::time::Instant;

use crate::option::{round_trip, set, KEEPS_ITS_BUFFERS, WINDOW};

const AT_FIRST: usize = 128 * 1024;
const A_WHILE: Duration = Duration::from_millis(250);
const ROUND_TRIPS: u32 = 2;

/// What a server has sent and its visitor's line has yet to take. Whatever the
/// visitor asks for next waits behind it, so it holds what keeps that line
/// busy and little more: two round trips to the server at the line's speed.
///
/// Left to itself the system lets it grow to megabytes, because it goes by the
/// fastest moment of a line.
pub(crate) struct Reserve<'a> {
    server: &'a TcpStream,
    line: Line,
    holds: usize,
}

impl<'a> Reserve<'a> {
    pub(crate) fn of(server: &'a TcpStream) -> io::Result<Self> {
        let mut reserve = Self {
            server,
            line: Line::new(),
            holds: 0,
        };
        reserve.hold(AT_FIRST)?;
        Ok(reserve)
    }

    /// Hears that the visitor's line took `bytes` more, and makes room for a
    /// faster one than it knew.
    pub(crate) fn gave(&mut self, bytes: usize) -> io::Result<()> {
        let Some(speed) = self.line.took(bytes) else {
            return Ok(());
        };
        self.hold(ahead(speed, round_trip(self.server)?))
    }

    fn hold(&mut self, bytes: usize) -> io::Result<()> {
        if bytes <= self.holds {
            return Ok(());
        }
        self.holds = bytes;
        let socket = SockRef::from(self.server);
        socket.set_recv_buffer_size(bytes)?;
        let room = socket.recv_buffer_size()?;
        if room < bytes {
            self.holds = usize::MAX;
            return set(self.server, KEEPS_ITS_BUFFERS, 0);
        }
        set(
            self.server,
            WINDOW,
            c_int::try_from(room).unwrap_or(c_int::MAX),
        )
    }
}

fn ahead(speed: f64, round_trip: Duration) -> usize {
    (speed * (round_trip * ROUND_TRIPS).as_secs_f64()) as usize
}

/// How fast a line takes what it is given.
struct Line {
    taken: usize,
    since: Instant,
    speed: f64,
}

impl Line {
    fn new() -> Self {
        Self {
            taken: 0,
            since: Instant::now(),
            speed: 0.0,
        }
    }

    /// The bytes a second it has kept up for two whiles, at the end of each.
    fn took(&mut self, bytes: usize) -> Option<f64> {
        self.taken += bytes;
        let spent = self.since.elapsed();
        if spent < A_WHILE {
            return None;
        }
        let before = self.speed;
        self.speed = self.taken as f64 / spent.as_secs_f64();
        self.taken = 0;
        self.since = Instant::now();
        Some(self.speed.min(before))
    }
}

#[cfg(test)]
#[allow(
    clippy::disallowed_methods,
    reason = "connects to a listener of its own"
)]
mod tests {
    use tokio::net::TcpListener;
    use tokio::time::advance;

    use super::*;

    const A_FILM: usize = 1 << 50;

    async fn two_ends() -> (TcpStream, TcpStream) {
        let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let at = listener.local_addr().unwrap();
        let far = TcpStream::connect(at).await.unwrap();
        (far, listener.accept().await.unwrap().0)
    }

    fn room(stream: &TcpStream) -> usize {
        SockRef::from(stream).recv_buffer_size().unwrap()
    }

    #[tokio::test]
    async fn it_makes_room_and_never_takes_it_back() {
        let (_far, server) = two_ends().await;
        let mut reserve = Reserve::of(&server).unwrap();
        let first = room(&server);

        reserve.hold(AT_FIRST + 32 * 1024).unwrap();
        let more = room(&server);
        reserve.hold(AT_FIRST).unwrap();

        assert_eq!(first, 2 * AT_FIRST);
        assert_eq!(more, 2 * (AT_FIRST + 32 * 1024));
        assert_eq!(room(&server), more);
    }

    #[test]
    fn it_holds_two_round_trips_to_the_server_at_the_lines_speed() {
        assert_eq!(ahead(1_000_000.0, Duration::from_millis(125)), 250_000);
    }

    #[tokio::test(start_paused = true)]
    async fn a_line_too_fast_for_what_may_be_asked_for_is_left_to_the_system() {
        let (_far, server) = two_ends().await;
        let mut reserve = Reserve::of(&server).unwrap();

        for _ in 0..2 {
            assert_eq!(reserve.holds, AT_FIRST);
            advance(A_WHILE).await;
            reserve.gave(A_FILM).unwrap();
        }

        assert_eq!(reserve.holds, usize::MAX);
    }

    #[tokio::test(start_paused = true)]
    async fn a_line_is_as_fast_as_it_stayed_for_two_whiles() {
        let mut line = Line::new();
        let mut speeds = Vec::new();

        for bytes in [250, 1000, 500, 500] {
            assert_eq!(line.took(bytes / 2), None);
            advance(A_WHILE).await;
            speeds.push(line.took(bytes / 2).unwrap());
        }

        assert_eq!(speeds, [0.0, 1000.0, 2000.0, 2000.0]);
    }
}
