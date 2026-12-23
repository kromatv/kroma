use std::io;

use bytes::BytesMut;
use tokio::io::{AsyncRead, AsyncReadExt};

/// `bytes` behind their length.
pub(crate) fn sized(bytes: &[u8]) -> io::Result<Vec<u8>> {
    let length = u16::try_from(bytes.len()).map_err(|_| invalid("too long to send"))?;
    Ok([&length.to_be_bytes(), bytes].concat())
}

pub(crate) async fn read_sized<R>(from: &mut R, most: usize) -> io::Result<Vec<u8>>
where
    R: AsyncRead + Unpin,
{
    let length = usize::from(from.read_u16().await?);
    if length > most {
        return Err(invalid("longer than it may be"));
    }
    read_bytes(from, length).await
}

pub(crate) async fn read_bytes<R>(from: &mut R, length: usize) -> io::Result<Vec<u8>>
where
    R: AsyncRead + Unpin,
{
    let mut bytes = BytesMut::zeroed(length);
    from.read_exact(&mut bytes).await?;
    Ok(bytes.into())
}

pub(crate) async fn read_text<R>(from: &mut R, most: usize) -> io::Result<String>
where
    R: AsyncRead + Unpin,
{
    String::from_utf8(read_sized(from, most).await?).map_err(|_| invalid("this is not text"))
}

pub(crate) fn invalid(why: &'static str) -> io::Error {
    io::Error::new(io::ErrorKind::InvalidData, why)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn what_is_sent_is_what_is_read() {
        let sent = sized(b"hello").unwrap();

        assert_eq!(sent, [0, 5, b'h', b'e', b'l', b'l', b'o']);
        assert_eq!(read_text(&mut &sent[..], 5).await.unwrap(), "hello");
    }

    #[tokio::test]
    async fn too_long_cut_short_or_not_text_is_refused() {
        let sent = sized(b"hello").unwrap();

        assert!(read_sized(&mut &sent[..], 4).await.is_err());
        assert!(read_sized(&mut &sent[..6], 5).await.is_err());
        assert!(read_text(&mut &[0, 1, 0xff][..], 5).await.is_err());
        assert!(sized(&vec![0; 70_000]).is_err());
    }
}
