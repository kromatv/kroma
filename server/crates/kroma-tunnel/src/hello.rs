//! How a server and a relay meet: the server shows its pass, the relay asks it
//! to sign a challenge, and each step ends with the relay's verdict.

use std::io;

use kroma_pass::Identity;
use serde::Serialize;
use tokio::io::{AsyncRead, AsyncReadExt, AsyncWrite, AsyncWriteExt};

use crate::text::{invalid, read_text, sized};
use crate::{nonce, Nonce};

const GREETING: [u8; 8] = *b"KROMA/T1";
const LONGEST_PASS: usize = 1024;
const LONGEST_SIGNATURE: usize = 128;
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

/// The server's half. `relay` is the name the answer is worth something to.
/// The nonce is what the relay signs a visitor's introduction for.
pub(crate) async fn meet<S>(
    stream: &mut S,
    relay: &str,
    (identity, pass): (&Identity, &str),
) -> Result<Nonce, Unmet>
where
    S: AsyncRead + AsyncWrite + Unpin,
{
    let ours = nonce()?;
    let hello = [&GREETING[..], &ours, &sized(pass.as_bytes())?].concat();
    stream.write_all(&hello).await?;
    verdict(stream).await?;
    prove(stream, relay, identity).await?;
    Ok(ours)
}

async fn prove<S>(stream: &mut S, relay: &str, identity: &Identity) -> Result<(), Unmet>
where
    S: AsyncRead + AsyncWrite + Unpin,
{
    let mut challenge = Nonce::default();
    stream.read_exact(&mut challenge).await?;
    let answer = identity.answer(relay, &challenge);
    stream.write_all(&sized(answer.as_bytes())?).await?;
    verdict(stream).await
}

async fn verdict<S: AsyncRead + Unpin>(stream: &mut S) -> Result<(), Unmet> {
    match stream.read_u8().await? {
        WELCOME => Ok(()),
        code => Err(Refusal::of(code).map_or_else(
            || invalid("an unknown answer from the relay").into(),
            Unmet::from,
        )),
    }
}

/// A server at a relay's door: what it showed, before the relay believes it.
#[derive(Debug)]
pub struct Knock {
    pub pass: String,
    pub nonce: Nonce,
}

impl Knock {
    /// Reads what the server says first.
    pub async fn read<S: AsyncRead + Unpin>(stream: &mut S) -> io::Result<Self> {
        let mut greeting = <[u8; GREETING.len()]>::default();
        stream.read_exact(&mut greeting).await?;
        if greeting != GREETING {
            return Err(invalid("this is not a KROMA server"));
        }
        let mut nonce = Nonce::default();
        stream.read_exact(&mut nonce).await?;
        let pass = read_text(stream, LONGEST_PASS).await?;
        Ok(Self { pass, nonce })
    }

    /// Sends a challenge, and returns it with the server's signature of it.
    pub async fn challenge<S>(stream: &mut S) -> io::Result<(Nonce, String)>
    where
        S: AsyncRead + AsyncWrite + Unpin,
    {
        let challenge = nonce()?;
        stream
            .write_all(&[&[WELCOME][..], &challenge].concat())
            .await?;
        let signature = read_text(stream, LONGEST_SIGNATURE).await?;
        Ok((challenge, signature))
    }

    /// Tells the server its connection now waits for a visitor.
    pub async fn welcome<S: AsyncWrite + Unpin>(stream: &mut S) -> io::Result<()> {
        stream.write_all(&[WELCOME]).await
    }

    /// Tells the server why its connection is about to close.
    pub async fn refuse<S>(stream: &mut S, refusal: Refusal) -> io::Result<()>
    where
        S: AsyncWrite + Unpin,
    {
        stream.write_all(&[refusal as u8]).await?;
        stream.shutdown().await
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use kroma_pass::Purpose;
    use tokio::io::duplex;

    const RELAY: &str = "eu1.example.net";

    fn identity() -> Identity {
        Identity::from_seed(&[3; 32]).unwrap()
    }

    #[tokio::test]
    async fn a_server_shows_its_pass_and_signs_the_challenge_for_this_relay() {
        let (mut server, mut relay) = duplex(4096);
        let key = identity();

        let met = async {
            let knock = Knock::read(&mut relay).await.unwrap();
            let (challenge, signature) = Knock::challenge(&mut relay).await.unwrap();
            Knock::welcome(&mut relay).await.unwrap();
            (knock, challenge, signature)
        };
        let credentials = (&key, "a pass");
        let (nonce, (knock, challenge, signature)) =
            tokio::join!(meet(&mut server, RELAY, credentials), met);

        assert_eq!(knock.pass, "a pass");
        assert_eq!(knock.nonce, nonce.unwrap());
        assert_ne!(knock.nonce, challenge);
        key.public()
            .verify(Purpose::Relay, &[RELAY.as_bytes(), &challenge], &signature)
            .unwrap();
    }

    #[tokio::test]
    async fn every_refusal_reaches_the_server_as_it_was_given() {
        for refusal in [Refusal::Pass, Refusal::Key, Refusal::Blocked, Refusal::Full] {
            let (mut server, mut relay) = duplex(4096);
            Knock::refuse(&mut relay, refusal).await.unwrap();

            let met = meet(&mut server, RELAY, (&identity(), "a pass")).await;

            assert!(matches!(met, Err(Unmet::Refused(told)) if told == refusal));
        }
    }

    #[tokio::test]
    async fn an_answer_nobody_knows_and_a_relay_that_hangs_up_are_told_apart_from_a_refusal() {
        let (mut server, mut relay) = duplex(4096);
        relay.write_all(&[99]).await.unwrap();
        let unknown = meet(&mut server, RELAY, (&identity(), "a pass")).await;
        drop(relay);
        let gone = meet(&mut server, RELAY, (&identity(), "a pass")).await;

        assert!(matches!(unknown, Err(Unmet::Lost(_))));
        assert!(matches!(gone, Err(Unmet::Lost(_))));
    }

    #[tokio::test]
    async fn a_stranger_and_a_pass_too_long_are_turned_away() {
        let stranger = [b'K'; 64];
        let long = [
            &GREETING[..],
            &[0; 32],
            &sized(&[b'a'; LONGEST_PASS + 1]).unwrap(),
        ]
        .concat();

        assert!(Knock::read(&mut &stranger[..]).await.is_err());
        assert!(Knock::read(&mut &long[..]).await.is_err());
    }
}
