//! The server side of SOCKS5 (RFC 1928) with username/password
//! authentication (RFC 1929), CONNECT only.

use std::net::IpAddr;

use anyhow::{bail, Context, Result};
use tokio::io::{AsyncRead, AsyncReadExt, AsyncWrite, AsyncWriteExt};

use crate::Host;

pub(crate) const VERSION: u8 = 0x05;
const NO_ACCEPTABLE_METHOD: u8 = 0xff;
pub(crate) const USER_PASSWORD: u8 = 0x02;
pub(crate) const AUTH_VERSION: u8 = 0x01;
pub(crate) const CONNECT: u8 = 0x01;
pub(crate) const ATYP_V4: u8 = 0x01;
pub(crate) const ATYP_NAME: u8 = 0x03;
pub(crate) const ATYP_V6: u8 = 0x04;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum Reply {
    Succeeded = 0x00,
    NotAllowed = 0x02,
    HostUnreachable = 0x04,
    ConnectionRefused = 0x05,
    CommandNotSupported = 0x07,
    AddressNotSupported = 0x08,
}

pub(crate) struct Credentials {
    pub(crate) username: String,
    pub(crate) password: String,
}

// An anonymous connection has no caller to decide for, so it is refused before
// it names a destination.
pub(crate) async fn accept_credentials<S>(stream: &mut S) -> Result<Credentials>
where
    S: AsyncRead + AsyncWrite + Unpin,
{
    accept_method(stream).await?;
    let [version] = read_array(stream).await?;
    if version != AUTH_VERSION {
        bail!("not a username/password negotiation");
    }
    let username = read_short_string(stream).await?;
    let password = read_short_string(stream).await?;
    Ok(Credentials { username, password })
}

async fn accept_method<S>(stream: &mut S) -> Result<()>
where
    S: AsyncRead + AsyncWrite + Unpin,
{
    let [version, offered] = read_array(stream).await?;
    if version != VERSION {
        bail!("not a SOCKS5 greeting");
    }
    if !read_bytes(stream, offered).await?.contains(&USER_PASSWORD) {
        stream.write_all(&[VERSION, NO_ACCEPTABLE_METHOD]).await?;
        bail!("the caller offered no username/password authentication");
    }
    stream.write_all(&[VERSION, USER_PASSWORD]).await?;
    Ok(())
}

pub(crate) async fn answer_credentials<S: AsyncWrite + Unpin>(
    stream: &mut S,
    ok: bool,
) -> Result<()> {
    stream
        .write_all(&[AUTH_VERSION, if ok { 0x00 } else { 0x01 }])
        .await?;
    Ok(())
}

pub(crate) async fn read_connect<S>(
    stream: &mut S,
) -> Result<std::result::Result<(Host, u16), Reply>>
where
    S: AsyncRead + Unpin,
{
    let [version, command, _, address_type] = read_array(stream).await?;
    if version != VERSION {
        bail!("not a SOCKS5 request");
    }
    let Some(host) = read_host(stream, address_type).await? else {
        return Ok(Err(Reply::AddressNotSupported));
    };
    let port = u16::from_be_bytes(read_array(stream).await?);
    if command != CONNECT {
        return Ok(Err(Reply::CommandNotSupported));
    }
    Ok(Ok((host, port)))
}

async fn read_host<S: AsyncRead + Unpin>(stream: &mut S, address_type: u8) -> Result<Option<Host>> {
    Ok(match address_type {
        ATYP_V4 => Some(Host::Ip(IpAddr::from(read_array::<4, S>(stream).await?))),
        ATYP_V6 => Some(Host::Ip(IpAddr::from(read_array::<16, S>(stream).await?))),
        ATYP_NAME => Some(Host::Name(read_short_string(stream).await?)),
        _ => None,
    })
}

pub(crate) async fn reply<S: AsyncWrite + Unpin>(stream: &mut S, reply: Reply) -> Result<()> {
    stream
        .write_all(&[VERSION, reply as u8, 0x00, ATYP_V4, 0, 0, 0, 0, 0, 0])
        .await?;
    Ok(())
}

async fn read_short_string<S: AsyncRead + Unpin>(stream: &mut S) -> Result<String> {
    let [length] = read_array(stream).await?;
    String::from_utf8(read_bytes(stream, length).await?)
        .context("a SOCKS5 string that is not UTF-8")
}

pub(crate) async fn read_array<const N: usize, S: AsyncRead + Unpin>(
    stream: &mut S,
) -> Result<[u8; N]> {
    let mut bytes = [0u8; N];
    stream.read_exact(&mut bytes).await?;
    Ok(bytes)
}

pub(crate) async fn read_bytes<S: AsyncRead + Unpin>(
    stream: &mut S,
    length: u8,
) -> Result<Vec<u8>> {
    let mut bytes = vec![0u8; usize::from(length)];
    stream.read_exact(&mut bytes).await?;
    Ok(bytes)
}

pub(crate) fn encode_short(value: &str) -> Result<Vec<u8>> {
    let len = u8::try_from(value.len()).context("a SOCKS5 string longer than 255 bytes")?;
    let mut out = Vec::with_capacity(value.len() + 1);
    out.push(len);
    out.extend_from_slice(value.as_bytes());
    Ok(out)
}

#[cfg(test)]
mod tests;
