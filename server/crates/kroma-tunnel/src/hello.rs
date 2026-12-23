//! How a server and a relay meet: the server shows its pass and signs a
//! challenge, and the relay gives its verdict. A server that seals does both at
//! once, after the two have agreed on keys. One that does not is asked for each.

use std::io;

use kroma_pass::{Identity, PublicKey};
use serde::Serialize;
use tokio::io::{AsyncRead, AsyncReadExt, AsyncWrite, AsyncWriteExt};

use crate::seal::{self, Seal};
use crate::text::{invalid, read_text, sized};
use crate::visit::LONGEST_INTRODUCTION;
use crate::{nonce, Introduction, Nonce, Relay};

const GREETING: [u8; 8] = *b"KROMA/T1";
const LONGEST_PASS: usize = 1024;
const LONGEST_SIGNATURE: usize = 128;
const LONGEST_PROOF: usize = 2 + LONGEST_PASS + 2 + LONGEST_SIGNATURE;
const WELCOME: u8 = 0;

/// What a server's connection starts with. A visitor's starts with a TLS
/// record, whose first byte is 22.
pub const FIRST_BYTE: u8 = GREETING[0];

/// Why a relay does not take a server's connection.
#[derive(Debug, Clone, Copy, PartialEq, Eq, thiserror::Error, Serialize)]
#[serde(rename_all = "camelCase")]
#[repr(u8)]
pub enum Refusal {
    #[error("the relay does not accept this server's pass")]
    Pass = 1,
    #[error("the server did not prove it holds the key of its pass")]
    Key = 2,
    #[error("the licence is blocked")]
    Blocked = 3,
    #[error("the server already has enough connections waiting")]
    Full = 4,
}

impl Refusal {
    fn of(code: u8) -> Option<Self> {
        [Self::Pass, Self::Key, Self::Blocked, Self::Full]
            .into_iter()
            .find(|refusal| *refusal as u8 == code)
    }
}

/// Why a server is not connected to a relay.
#[derive(Debug, thiserror::Error)]
pub(crate) enum Unmet {
    #[error(transparent)]
    Refused(#[from] Refusal),
    #[error(transparent)]
    Lost(#[from] io::Error),
}

/// A server the relay took, waiting for a visitor.
pub(crate) struct Met {
    nonce: Nonce,
    seal: Option<Seal>,
}

/// The server's half. Whether it seals is for `relay` to say and for nobody on
/// the way: it does not try again in the open.
pub(crate) async fn meet<S>(
    stream: &mut S,
    relay: &Relay,
    credentials: (&Identity, &str),
) -> Result<Met, Unmet>
where
    S: AsyncRead + AsyncWrite + Unpin,
{
    if relay.sealed {
        meet_sealed(stream, relay, credentials).await
    } else {
        meet_open(stream, &relay.name, credentials).await
    }
}

async fn meet_sealed<S>(
    stream: &mut S,
    relay: &Relay,
    (identity, pass): (&Identity, &str),
) -> Result<Met, Unmet>
where
    S: AsyncRead + AsyncWrite + Unpin,
{
    let (mut seal, nonce) = Seal::offer(stream, (&relay.name, &relay.key)).await?;
    let answer = identity.answer(&relay.name, &nonce);
    let proof = [sized(pass.as_bytes())?, sized(answer.as_bytes())?].concat();
    seal.say(stream, &proof).await?;
    let verdict = seal.hear(stream, 1).await?;
    accepted(&mut &verdict[..]).await?;
    Ok(Met {
        nonce,
        seal: Some(seal),
    })
}

async fn meet_open<S>(
    stream: &mut S,
    relay: &str,
    (identity, pass): (&Identity, &str),
) -> Result<Met, Unmet>
where
    S: AsyncRead + AsyncWrite + Unpin,
{
    let ours = nonce()?;
    let hello = [&GREETING[..], &ours, &sized(pass.as_bytes())?].concat();
    stream.write_all(&hello).await?;
    accepted(stream).await?;
    prove(stream, relay, identity).await?;
    accepted(stream).await?;
    Ok(Met {
        nonce: ours,
        seal: None,
    })
}

async fn prove<S>(stream: &mut S, relay: &str, identity: &Identity) -> io::Result<()>
where
    S: AsyncRead + AsyncWrite + Unpin,
{
    let mut challenge = Nonce::default();
    stream.read_exact(&mut challenge).await?;
    let answer = identity.answer(relay, &challenge);
    stream.write_all(&sized(answer.as_bytes())?).await
}

async fn accepted<S: AsyncRead + Unpin>(stream: &mut S) -> Result<(), Unmet> {
    match stream.read_u8().await? {
        WELCOME => Ok(()),
        code => Err(Refusal::of(code).map_or_else(
            || invalid("an unknown answer from the relay").into(),
            Unmet::from,
        )),
    }
}

impl Met {
    /// Waits for the relay, whose key is `key`, to bring a visitor.
    pub(crate) async fn visitor<S>(
        self,
        stream: &mut S,
        key: &PublicKey,
    ) -> io::Result<Introduction>
    where
        S: AsyncRead + Unpin,
    {
        match self.seal {
            None => Introduction::read(stream, key, &self.nonce).await,
            Some(mut seal) => {
                let said = seal.hear(stream, LONGEST_INTRODUCTION).await?;
                Introduction::read(&mut &said[..], key, &self.nonce).await
            }
        }
    }
}

/// A server at a relay's door: what it showed, before the relay believes it.
pub struct Knock {
    pub pass: String,
    nonce: Nonce,
    sealed: Option<Sealed>,
}

struct Sealed {
    seal: Seal,
    answer: String,
}

impl Knock {
    /// Reads what the server says first, to the relay of this name and key.
    pub async fn read<S>(stream: &mut S, relay: (&str, &Identity)) -> io::Result<Self>
    where
        S: AsyncRead + AsyncWrite + Unpin,
    {
        let mut greeting = <[u8; GREETING.len()]>::default();
        stream.read_exact(&mut greeting).await?;
        match greeting {
            GREETING => Self::open(stream).await,
            seal::GREETING => Self::sealed(stream, relay).await,
            _ => Err(invalid("this is not a KROMA server")),
        }
    }

    async fn open<S: AsyncRead + Unpin>(stream: &mut S) -> io::Result<Self> {
        let mut nonce = Nonce::default();
        stream.read_exact(&mut nonce).await?;
        Ok(Self {
            pass: read_text(stream, LONGEST_PASS).await?,
            nonce,
            sealed: None,
        })
    }

    async fn sealed<S>(stream: &mut S, relay: (&str, &Identity)) -> io::Result<Self>
    where
        S: AsyncRead + AsyncWrite + Unpin,
    {
        let (mut seal, nonce) = Seal::answer(stream, relay).await?;
        let proof = seal.hear(stream, LONGEST_PROOF).await?;
        let proof = &mut &proof[..];
        Ok(Self {
            pass: read_text(proof, LONGEST_PASS).await?,
            nonce,
            sealed: Some(Sealed {
                answer: read_text(proof, LONGEST_SIGNATURE).await?,
                seal,
            }),
        })
    }

    /// The challenge of this connection, and the server's signature of it.
    pub async fn proof<S>(&self, stream: &mut S) -> io::Result<(Nonce, String)>
    where
        S: AsyncRead + AsyncWrite + Unpin,
    {
        if let Some(Sealed { answer, .. }) = &self.sealed {
            return Ok((self.nonce, answer.clone()));
        }
        let challenge = nonce()?;
        stream
            .write_all(&[&[WELCOME][..], &challenge].concat())
            .await?;
        let signature = read_text(stream, LONGEST_SIGNATURE).await?;
        Ok((challenge, signature))
    }

    /// Tells the server its connection now waits for a visitor.
    pub async fn welcome<S: AsyncWrite + Unpin>(&mut self, stream: &mut S) -> io::Result<()> {
        self.say(stream, &[WELCOME]).await
    }

    /// Tells the server why its connection is about to close.
    pub async fn refuse<S>(&mut self, stream: &mut S, refusal: Refusal) -> io::Result<()>
    where
        S: AsyncWrite + Unpin,
    {
        self.say(stream, &[refusal as u8]).await?;
        stream.shutdown().await
    }

    /// Brings the server a visitor, in the name of the relay whose key is
    /// `key`. What follows on the connection is the visitor's.
    pub async fn introduce<S>(
        &mut self,
        stream: &mut S,
        (visitor, key): (&Introduction, &Identity),
    ) -> io::Result<()>
    where
        S: AsyncWrite + Unpin,
    {
        self.say(stream, &visitor.signed(key, &self.nonce)?).await
    }

    async fn say<S: AsyncWrite + Unpin>(&mut self, stream: &mut S, said: &[u8]) -> io::Result<()> {
        match &mut self.sealed {
            Some(Sealed { seal, .. }) => seal.say(stream, said).await,
            None => stream.write_all(said).await,
        }
    }
}

#[cfg(test)]
mod tests;
