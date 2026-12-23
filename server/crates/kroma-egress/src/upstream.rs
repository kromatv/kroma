//! The client side of SOCKS5, to chain a connection through an upstream proxy
//! that resolves the name on its own side of the tunnel.

use std::net::IpAddr;

use anyhow::{bail, Context, Result};
use tokio::io::AsyncWriteExt;
use tokio::net::TcpStream;

use crate::protocol::{
    encode_short, read_array, read_bytes, ATYP_NAME, ATYP_V4, ATYP_V6, AUTH_VERSION, CONNECT,
    USER_PASSWORD, VERSION,
};
use crate::{Host, Upstream};

const NO_AUTH: u8 = 0x00;

pub(crate) async fn connect(upstream: &Upstream, host: &Host, port: u16) -> Result<TcpStream> {
    let mut stream = dial(&upstream.address).await?;
    sign_in(&mut stream, upstream.credentials.as_ref()).await?;
    ask_for(&mut stream, host, port).await?;
    Ok(stream)
}

#[expect(
    clippy::disallowed_methods,
    reason = "the egress gateway dials the upstream network the policy routed this connection to"
)]
async fn dial(address: &str) -> Result<TcpStream> {
    let stream = TcpStream::connect(address)
        .await
        .with_context(|| format!("reach the upstream proxy at {address}"))?;
    stream.set_nodelay(true)?;
    Ok(stream)
}

async fn sign_in(stream: &mut TcpStream, credentials: Option<&(String, String)>) -> Result<()> {
    let Some((username, password)) = credentials else {
        return agree_on(stream, NO_AUTH).await;
    };
    agree_on(stream, USER_PASSWORD).await?;
    let mut request = vec![AUTH_VERSION];
    request.extend(encode_short(username)?);
    request.extend(encode_short(password)?);
    stream.write_all(&request).await?;
    let [_, status] = read_array(stream).await?;
    if status != 0x00 {
        bail!("the upstream proxy refused the credentials");
    }
    Ok(())
}

async fn agree_on(stream: &mut TcpStream, method: u8) -> Result<()> {
    stream.write_all(&[VERSION, 1, method]).await?;
    if read_array(stream).await? != [VERSION, method] {
        bail!("the upstream proxy refused the authentication method");
    }
    Ok(())
}

async fn ask_for(stream: &mut TcpStream, host: &Host, port: u16) -> Result<()> {
    stream.write_all(&connect_request(host, port)?).await?;
    let [_, code, _, bound_type] = read_array(stream).await?;
    if code != 0x00 {
        bail!("the upstream proxy could not reach {host}:{port} (reply {code})");
    }
    skip_bound_address(stream, bound_type).await
}

async fn skip_bound_address(stream: &mut TcpStream, bound_type: u8) -> Result<()> {
    let length = match bound_type {
        ATYP_V4 => 4,
        ATYP_V6 => 16,
        ATYP_NAME => {
            let [length] = read_array(stream).await?;
            length
        }
        other => bail!("the upstream proxy answered an unknown address type {other}"),
    };
    read_bytes(stream, length).await?;
    let _port: [u8; 2] = read_array(stream).await?;
    Ok(())
}

fn connect_request(host: &Host, port: u16) -> Result<Vec<u8>> {
    let mut request = vec![VERSION, CONNECT, 0x00];
    match host {
        Host::Name(name) => {
            request.push(ATYP_NAME);
            request.extend(encode_short(name)?);
        }
        Host::Ip(IpAddr::V4(v4)) => {
            request.push(ATYP_V4);
            request.extend_from_slice(&v4.octets());
        }
        Host::Ip(IpAddr::V6(v6)) => {
            request.push(ATYP_V6);
            request.extend_from_slice(&v6.octets());
        }
    }
    request.extend_from_slice(&port.to_be_bytes());
    Ok(request)
}

#[cfg(test)]
mod tests;
