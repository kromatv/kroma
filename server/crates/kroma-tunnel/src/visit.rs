use std::io;
use std::net::SocketAddr;
use std::pin::Pin;
use std::task::{Context, Poll};

use bytes::{Buf, Bytes};
use kroma_pass::{Identity, PublicKey, Purpose};
use tokio::io::{AsyncRead, AsyncWrite, ReadBuf};
use tokio::net::TcpStream;

use crate::text::{invalid, read_sized, read_text, sized};
use crate::Nonce;

const LONGEST_ADDRESS: usize = 64;
const LONGEST_SIGNATURE: usize = 128;
const MOST_FIRST_BYTES: usize = 32 * 1024;
pub(crate) const LONGEST_INTRODUCTION: usize =
    2 + LONGEST_ADDRESS + 2 + LONGEST_SIGNATURE + 2 + MOST_FIRST_BYTES;

/// What a relay says of the visitor it brings: the address they connect from
/// and the bytes they already sent. The relay signs both for one connection,
/// so nobody on the way can put another address on a visitor, nor send their
/// own bytes under this one's address.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Introduction {
    pub from: SocketAddr,
    pub first: Bytes,
}

impl Introduction {
    /// What the relay whose key is `key` says of the visitor, over the
    /// connection `nonce` was made for.
    pub(crate) fn signed(&self, key: &Identity, nonce: &Nonce) -> io::Result<Vec<u8>> {
        let from = self.from.to_string();
        let signature = key.sign(Purpose::Visit, &[nonce, from.as_bytes(), &self.first]);
        Ok([
            sized(from.as_bytes())?,
            sized(signature.as_bytes())?,
            sized(&self.first)?,
        ]
        .concat())
    }

    pub(crate) async fn read<S>(stream: &mut S, key: &PublicKey, nonce: &Nonce) -> io::Result<Self>
    where
        S: AsyncRead + Unpin,
    {
        let from = read_text(stream, LONGEST_ADDRESS).await?;
        let signature = read_text(stream, LONGEST_SIGNATURE).await?;
        let first = read_sized(stream, MOST_FIRST_BYTES).await?;
        key.verify(
            Purpose::Visit,
            &[nonce, from.as_bytes(), &first],
            &signature,
        )
        .map_err(|_| invalid("the relay did not sign this visitor"))?;
        let from = from
            .parse()
            .map_err(|_| invalid("the visitor has no address"))?;
        Ok(Self {
            from,
            first: first.into(),
        })
    }
}

/// A visitor's connection to this server, by way of a relay. It reads and
/// writes like the socket the visitor would have opened here themselves.
#[derive(Debug)]
pub struct Visit {
    pub(crate) from: SocketAddr,
    pub(crate) first: Bytes,
    pub(crate) stream: TcpStream,
}

impl Visit {
    /// The address the relay saw the visitor connect from.
    pub fn from(&self) -> SocketAddr {
        self.from
    }
}

impl AsyncRead for Visit {
    fn poll_read(
        mut self: Pin<&mut Self>,
        cx: &mut Context<'_>,
        into: &mut ReadBuf<'_>,
    ) -> Poll<io::Result<()>> {
        if self.first.has_remaining() {
            let length = self.first.remaining().min(into.remaining());
            into.put_slice(&self.first.split_to(length));
            return Poll::Ready(Ok(()));
        }
        Pin::new(&mut self.stream).poll_read(cx, into)
    }
}

impl AsyncWrite for Visit {
    fn poll_write(
        mut self: Pin<&mut Self>,
        cx: &mut Context<'_>,
        bytes: &[u8],
    ) -> Poll<io::Result<usize>> {
        Pin::new(&mut self.stream).poll_write(cx, bytes)
    }

    fn poll_write_vectored(
        mut self: Pin<&mut Self>,
        cx: &mut Context<'_>,
        slices: &[io::IoSlice<'_>],
    ) -> Poll<io::Result<usize>> {
        Pin::new(&mut self.stream).poll_write_vectored(cx, slices)
    }

    fn is_write_vectored(&self) -> bool {
        self.stream.is_write_vectored()
    }

    fn poll_flush(mut self: Pin<&mut Self>, cx: &mut Context<'_>) -> Poll<io::Result<()>> {
        Pin::new(&mut self.stream).poll_flush(cx)
    }

    fn poll_shutdown(mut self: Pin<&mut Self>, cx: &mut Context<'_>) -> Poll<io::Result<()>> {
        Pin::new(&mut self.stream).poll_shutdown(cx)
    }
}

#[cfg(test)]
#[allow(
    clippy::disallowed_methods,
    reason = "connects to a listener of its own"
)]
mod tests {
    use super::*;
    use tokio::io::{AsyncReadExt, AsyncWriteExt};
    use tokio::net::TcpListener;

    const NONCE: Nonce = [7; 32];

    fn relay() -> Identity {
        Identity::from_seed(&[4; 32]).unwrap()
    }

    fn introduction() -> Introduction {
        Introduction {
            from: "81.2.69.160:51000".parse().unwrap(),
            first: Bytes::from_static(b"\x16\x03\x01hello"),
        }
    }

    fn sent() -> Vec<u8> {
        introduction().signed(&relay(), &NONCE).unwrap()
    }

    #[tokio::test]
    async fn the_server_reads_the_visitor_the_relay_introduced() {
        let said = sent();

        let read = Introduction::read(&mut &said[..], &relay().public(), &NONCE).await;

        assert_eq!(read.unwrap(), introduction());
    }

    #[tokio::test]
    async fn another_address_other_bytes_another_connection_or_another_relay_is_refused() {
        let said = sent();
        let key = relay().public();
        let changed = |at: usize| {
            let mut said = said.clone();
            said[at] ^= 1;
            said
        };
        let stranger = Identity::from_seed(&[5; 32]).unwrap().public();

        for (said, key, nonce) in [
            (changed(2), key, NONCE),
            (changed(said.len() - 1), key, NONCE),
            (said.clone(), key, [8; 32]),
            (said.clone(), stranger, NONCE),
        ] {
            assert!(Introduction::read(&mut &said[..], &key, &nonce)
                .await
                .is_err());
        }
    }

    #[tokio::test]
    async fn an_address_that_is_none_is_refused_though_the_relay_signed_it() {
        let signature = relay().sign(Purpose::Visit, &[&NONCE, b"nowhere", b""]);
        let said = [&b"nowhere"[..], signature.as_bytes(), b""].map(|part| sized(part).unwrap());

        let read = Introduction::read(&mut &said.concat()[..], &relay().public(), &NONCE).await;

        assert_eq!(read.unwrap_err().to_string(), "the visitor has no address");
    }

    #[tokio::test]
    async fn a_visit_starts_with_the_bytes_already_sent_then_reads_the_socket() {
        let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let mut relay = TcpStream::connect(listener.local_addr().unwrap())
            .await
            .unwrap();
        let (stream, _) = listener.accept().await.unwrap();
        let mut visit = Visit {
            from: introduction().from,
            first: Bytes::from_static(b"first "),
            stream,
        };

        relay.write_all(b"then").await.unwrap();
        relay.shutdown().await.unwrap();
        let mut read = String::new();
        visit.read_to_string(&mut read).await.unwrap();
        visit.write_all(b"back").await.unwrap();
        visit.shutdown().await.unwrap();
        let mut back = String::new();
        relay.read_to_string(&mut back).await.unwrap();

        assert_eq!(read, "first then");
        assert_eq!(back, "back");
        assert_eq!(visit.from(), introduction().from);
        assert!(visit.is_write_vectored());
    }
}
