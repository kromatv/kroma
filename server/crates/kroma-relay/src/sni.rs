use std::io;

use bytes::{Bytes, BytesMut};
use rustls::server::Acceptor;
use tokio::io::{AsyncRead, AsyncReadExt};

const MOST: usize = 16 * 1024;

/// How a visitor's session starts: the host it names, and the bytes that said
/// so, which the server needs too.
#[derive(Debug)]
pub(crate) struct Opening {
    pub(crate) host: Option<String>,
    pub(crate) first: Bytes,
}

impl Opening {
    /// Reads until the visitor has said which host they want.
    pub(crate) async fn read<S: AsyncRead + Unpin>(stream: &mut S) -> io::Result<Self> {
        let mut acceptor = Acceptor::default();
        let mut said = BytesMut::with_capacity(4096);
        while said.len() < MOST {
            let known = said.len();
            if stream.read_buf(&mut said).await? == 0 {
                return Err(io::ErrorKind::UnexpectedEof.into());
            }
            if let Some(host) = understood(&mut acceptor, &said[known..])? {
                return Ok(Self {
                    host,
                    first: said.freeze(),
                });
            }
        }
        Err(invalid("a first message this long is no visitor's"))
    }
}

fn understood(acceptor: &mut Acceptor, mut said: &[u8]) -> io::Result<Option<Option<String>>> {
    while !said.is_empty() {
        acceptor.read_tls(&mut said)?;
        let accepted = acceptor
            .accept()
            .map_err(|_| invalid("this is not the start of a TLS session"))?;
        if let Some(accepted) = accepted {
            let host = accepted.client_hello().server_name().map(str::to_owned);
            return Ok(Some(host));
        }
    }
    Ok(None)
}

fn invalid(why: &'static str) -> io::Error {
    io::Error::new(io::ErrorKind::InvalidData, why)
}

#[cfg(test)]
mod tests;
