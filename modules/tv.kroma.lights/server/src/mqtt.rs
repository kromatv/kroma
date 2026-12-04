//! The MQTT broker the admin set: each event goes out as one message, at most
//! once, on a connection opened for it.

use std::io::{Read, Write};
use std::net::TcpStream;
use std::time::Duration;

use kroma::anyhow::{anyhow, bail, Context, Result};

pub const MQTT: &str = "mqtt";
const DEFAULT_PORT: u16 = 1883;
const DEFAULT_TOPIC: &str = "kroma";
const WAIT: Duration = Duration::from_secs(5);
const KEEP_ALIVE_SECS: u16 = 30;
const CONNECT: u8 = 0x10;
const CONNACK: u8 = 0x20;
const PUBLISH: u8 = 0x30;
const DISCONNECT: [u8; 2] = [0xE0, 0x00];
const CLEAN_SESSION: u8 = 0x02;
const WITH_PASSWORD: u8 = 0x40;
const WITH_USER: u8 = 0x80;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Broker {
    pub address: String,
    pub user: Option<String>,
    pub password: Option<String>,
    pub topic: String,
}

impl Broker {
    pub fn at(url: &str) -> Option<Self> {
        let authority = url.trim().strip_prefix("mqtt://")?.split('/').next()?;
        if authority.is_empty() || authority.contains('@') {
            return None;
        }
        Some(Self {
            address: with_port(authority),
            user: None,
            password: None,
            topic: DEFAULT_TOPIC.to_string(),
        })
    }

    pub fn signed_in(self, user: Option<&str>, password: Option<&str>) -> Self {
        Self {
            user: given(user),
            password: given(password),
            ..self
        }
    }

    pub fn under(self, topic: Option<&str>) -> Self {
        let topic = topic
            .map(|topic| topic.trim().trim_matches('/'))
            .unwrap_or_default();
        if topic.is_empty() || topic.contains(['+', '#']) {
            return self;
        }
        Self {
            topic: topic.to_string(),
            ..self
        }
    }
}

fn given(field: Option<&str>) -> Option<String> {
    field
        .map(str::trim)
        .filter(|field| !field.is_empty())
        .map(str::to_string)
}

fn with_port(authority: &str) -> String {
    let port_given = match authority.rfind(']') {
        Some(end) => authority[end..].contains(':'),
        None => authority.contains(':'),
    };
    if port_given {
        authority.to_string()
    } else {
        format!("{authority}:{DEFAULT_PORT}")
    }
}

pub fn publish(broker: &Broker, event: &str, payload: &[u8]) -> Result<()> {
    let letter = letter(broker, event, payload)?;
    let mut stream = TcpStream::connect(&broker.address)
        .with_context(|| format!("reach the broker at {}", broker.address))?;
    stream.set_read_timeout(Some(WAIT))?;
    stream.set_write_timeout(Some(WAIT))?;
    exchange(&mut stream, broker, &letter)
}

pub fn exchange<S: Read + Write>(stream: &mut S, broker: &Broker, letter: &[u8]) -> Result<()> {
    stream.write_all(&connect(broker)?)?;
    accepted(stream)?;
    stream.write_all(letter)?;
    stream.write_all(&DISCONNECT)?;
    stream.flush()?;
    Ok(())
}

pub fn letter(broker: &Broker, event: &str, payload: &[u8]) -> Result<Vec<u8>> {
    let mut body = Vec::new();
    field(&mut body, format!("{}/{event}", broker.topic).as_bytes())?;
    body.extend_from_slice(payload);
    Ok(packet(PUBLISH, body))
}

fn connect(broker: &Broker) -> Result<Vec<u8>> {
    let mut flags = CLEAN_SESSION;
    let mut body = Vec::new();
    field(&mut body, b"MQTT")?;
    body.push(4);
    let flags_at = body.len();
    body.push(0);
    body.extend(KEEP_ALIVE_SECS.to_be_bytes());
    field(&mut body, b"")?;
    for (flag, given) in [(WITH_USER, &broker.user), (WITH_PASSWORD, &broker.password)] {
        if let Some(given) = given {
            flags |= flag;
            field(&mut body, given.as_bytes())?;
        }
    }
    body[flags_at] = flags;
    Ok(packet(CONNECT, body))
}

fn accepted<S: Read>(stream: &mut S) -> Result<()> {
    let mut answer = [0u8; 4];
    stream
        .read_exact(&mut answer)
        .context("the broker closed the connection without an answer")?;
    match answer {
        [CONNACK, 2, _, 0] => Ok(()),
        [CONNACK, 2, _, 4 | 5] => bail!("the broker refused the user name or the password"),
        [CONNACK, 2, _, code] => bail!("the broker refused the connection (code {code})"),
        _ => Err(anyhow!("the broker did not answer as MQTT 3.1.1 does")),
    }
}

fn field(body: &mut Vec<u8>, bytes: &[u8]) -> Result<()> {
    let length = u16::try_from(bytes.len()).context("a field longer than MQTT allows")?;
    body.extend(length.to_be_bytes());
    body.extend_from_slice(bytes);
    Ok(())
}

fn packet(kind: u8, body: Vec<u8>) -> Vec<u8> {
    let mut packet = vec![kind];
    packet.extend(remaining_length(body.len()));
    packet.extend(body);
    packet
}

pub fn remaining_length(mut length: usize) -> Vec<u8> {
    let mut encoded = Vec::new();
    loop {
        let mut byte = u8::try_from(length % 128).unwrap_or_default();
        length /= 128;
        if length > 0 {
            byte |= 0x80;
        }
        encoded.push(byte);
        if length == 0 {
            return encoded;
        }
    }
}
