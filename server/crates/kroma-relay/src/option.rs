//! The socket options no crate here wraps.

use std::ffi::c_int;
use std::io;
use std::mem::MaybeUninit;
use std::os::fd::AsRawFd;
use std::time::Duration;

use tokio::net::TcpStream;

/// An option of a socket: the layer it is of, and its number there.
type Which = (c_int, c_int);

pub(crate) const WAKES_AT: Which = (libc::SOL_SOCKET, libc::SO_RCVLOWAT);
pub(crate) const KEEPS_ITS_BUFFERS: Which = (libc::SOL_SOCKET, libc::SO_BUF_LOCK);
pub(crate) const WINDOW: Which = (libc::IPPROTO_TCP, libc::TCP_WINDOW_CLAMP);

pub(crate) fn set(stream: &TcpStream, (layer, option): Which, value: c_int) -> io::Result<()> {
    // SAFETY: the socket belongs to `stream` and the value to this function,
    // both outlive the call, and the length is the value's own.
    let set = unsafe {
        libc::setsockopt(
            stream.as_raw_fd(),
            layer,
            option,
            (&raw const value).cast(),
            size_of::<c_int>() as libc::socklen_t,
        )
    };
    if set == 0 {
        Ok(())
    } else {
        Err(io::Error::last_os_error())
    }
}

/// How long a byte takes to the other side of `stream` and back.
pub(crate) fn round_trip(stream: &TcpStream) -> io::Result<Duration> {
    let mut told = MaybeUninit::<libc::tcp_info>::zeroed();
    let mut length = size_of::<libc::tcp_info>() as libc::socklen_t;
    // SAFETY: the socket belongs to `stream`, and the kernel writes at most
    // `length` bytes, which is the size of what they go to.
    let got = unsafe {
        libc::getsockopt(
            stream.as_raw_fd(),
            libc::IPPROTO_TCP,
            libc::TCP_INFO,
            told.as_mut_ptr().cast(),
            &raw mut length,
        )
    };
    if got != 0 {
        return Err(io::Error::last_os_error());
    }
    // SAFETY: it holds nothing but whole numbers, for which every byte the
    // kernel left at zero is a value.
    let told = unsafe { told.assume_init() };
    Ok(Duration::from_micros(told.tcpi_rtt.into()))
}

#[cfg(test)]
#[allow(
    clippy::disallowed_methods,
    reason = "connects to a listener of its own"
)]
mod tests {
    use tokio::net::TcpListener;

    use super::*;

    #[tokio::test]
    async fn the_way_to_oneself_is_short_and_not_nothing() {
        let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let near = TcpStream::connect(listener.local_addr().unwrap())
            .await
            .unwrap();

        let took = round_trip(&near).unwrap();

        assert!(
            took > Duration::ZERO && took < Duration::from_secs(1),
            "{took:?}"
        );
    }

    #[tokio::test]
    async fn what_the_system_does_not_know_is_an_error() {
        let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let near = TcpStream::connect(listener.local_addr().unwrap())
            .await
            .unwrap();

        assert!(set(&near, (libc::SOL_SOCKET, c_int::MAX), 1).is_err());
    }
}
