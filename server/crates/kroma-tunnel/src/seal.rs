//! What a server and a relay say to each other so that nobody on the way reads
//! it. The server sends an X-Wing key made for this connection alone, and the
//! relay signs what the two of them made of it with the key the server knows it
//! by. Neither end keeps anything that would open the connection later.

use std::io;

use aws_lc_rs::aead::nonce_sequence::{Counter64, Counter64Builder};
use aws_lc_rs::aead::{Aad, BoundKey, OpeningKey, SealingKey, UnboundKey, AES_256_GCM};
use aws_lc_rs::digest::{digest, SHA256};
use aws_lc_rs::hkdf::{Salt, HKDF_SHA256};
use kroma_pass::{Identity, PublicKey, Purpose};
use kroma_seal::xwing::{self, Offer, Secret, ANSWER_LEN, OFFER_LEN};
use tokio::io::{AsyncRead, AsyncWrite, AsyncWriteExt};

use crate::text::{invalid, read_bytes, read_sized, read_text, sized};
use crate::Nonce;

/// What a server that seals starts with.
pub(crate) const GREETING: [u8; 8] = *b"KROMA/T2";

const SALT: &[u8] = b"kroma.tunnel.v2";
const LONGEST_SIGNATURE: usize = 128;
const KEY_LEN: usize = 32;
const TAG_LEN: usize = 16;
const BLOCK: usize = 256;

/// One end's keys for one connection: one for what it says, one for what it
/// hears. Each message has a number, so none can be left out, changed or sent
/// again.
pub(crate) struct Seal {
    says: SealingKey<Counter64>,
    hears: OpeningKey<Counter64>,
}

struct Keys {
    server: [u8; KEY_LEN],
    relay: [u8; KEY_LEN],
    nonce: Nonce,
}

impl Seal {
    /// The server's half, with the relay of this name and key. The nonce is
    /// what each end signs for this connection.
    pub(crate) async fn offer<S>(
        stream: &mut S,
        relay: (&str, &PublicKey),
    ) -> io::Result<(Self, Nonce)>
    where
        S: AsyncRead + AsyncWrite + Unpin,
    {
        let offer = Offer::make().map_err(io::Error::other)?;
        stream
            .write_all(&[&GREETING, offer.public()].concat())
            .await?;
        let answer = read_bytes(stream, ANSWER_LEN).await?;
        let secret = offer.open(&answer).map_err(unusable)?;
        let keys = Keys::of(&secret, &[offer.public(), &answer])?;
        let mut seal = Self::with(&keys.server, &keys.relay)?;
        seal.recognise(stream, relay, &keys.nonce).await?;
        Ok((seal, keys.nonce))
    }

    async fn recognise<S>(
        &mut self,
        stream: &mut S,
        (name, key): (&str, &PublicKey),
        nonce: &Nonce,
    ) -> io::Result<()>
    where
        S: AsyncRead + Unpin,
    {
        let signed = self.hear(stream, LONGEST_SIGNATURE).await?;
        let signature = read_text(&mut &signed[..], LONGEST_SIGNATURE).await?;
        key.verify(Purpose::Seal, &[name.as_bytes(), nonce], &signature)
            .map_err(|_| invalid("this is not the relay it should be"))
    }

    /// The half of the relay called `name`, once it has read the greeting.
    pub(crate) async fn answer<S>(
        stream: &mut S,
        (name, key): (&str, &Identity),
    ) -> io::Result<(Self, Nonce)>
    where
        S: AsyncRead + AsyncWrite + Unpin,
    {
        let offer = read_bytes(stream, OFFER_LEN).await?;
        let (answer, secret) = xwing::answer(&offer).map_err(unusable)?;
        let keys = Keys::of(&secret, &[&offer, &answer])?;
        let mut seal = Self::with(&keys.relay, &keys.server)?;
        let signature = key.sign(Purpose::Seal, &[name.as_bytes(), &keys.nonce]);
        let signed = seal.seal(&sized(signature.as_bytes())?)?;
        stream.write_all(&[answer, signed].concat()).await?;
        Ok((seal, keys.nonce))
    }

    pub(crate) async fn say<S>(&mut self, stream: &mut S, said: &[u8]) -> io::Result<()>
    where
        S: AsyncWrite + Unpin,
    {
        stream.write_all(&self.seal(said)?).await
    }

    /// The next message, with the zeroes that hide how long it was. It is
    /// `most` bytes at most without them.
    pub(crate) async fn hear<S>(&mut self, stream: &mut S, most: usize) -> io::Result<Vec<u8>>
    where
        S: AsyncRead + Unpin,
    {
        let mut sealed = read_sized(stream, most.next_multiple_of(BLOCK) + TAG_LEN).await?;
        let opened = self
            .hears
            .open_in_place(Aad::empty(), &mut sealed)
            .map_err(|_| invalid("this was not sealed for this connection"))?
            .len();
        sealed.truncate(opened);
        Ok(sealed)
    }

    fn seal(&mut self, said: &[u8]) -> io::Result<Vec<u8>> {
        let mut text = said.to_vec();
        text.resize(said.len().next_multiple_of(BLOCK), 0);
        let sealed = self.says.seal_in_place_append_tag(Aad::empty(), &mut text);
        sealed.map_err(|_| io::Error::other("sealing failed"))?;
        sized(&text)
    }

    fn with(says: &[u8], hears: &[u8]) -> io::Result<Self> {
        let key = |bytes| {
            UnboundKey::new(&AES_256_GCM, bytes).map_err(|_| io::Error::other("this is no key"))
        };
        Ok(Self {
            says: SealingKey::new(key(says)?, Counter64Builder::new().build()),
            hears: OpeningKey::new(key(hears)?, Counter64Builder::new().build()),
        })
    }
}

impl Keys {
    /// They rest on all that went by, so an end that was sent something else
    /// has other keys.
    fn of(secret: &Secret, went_by: &[&[u8]; 2]) -> io::Result<Self> {
        let all = digest(&SHA256, &[&GREETING, went_by[0], went_by[1]].concat());
        let from = Salt::new(HKDF_SHA256, SALT).extract(secret);
        let key = |of: &[u8]| {
            let mut key = <[u8; KEY_LEN]>::default();
            let named = [of, all.as_ref()];
            let filled = from.expand(&named, HKDF_SHA256).and_then(|bytes| bytes.fill(&mut key));
            let filled = filled.map_err(|_| io::Error::other("deriving the keys failed"));
            filled.map(|()| key)
        };
        Ok(Self {
            server: key(b"server")?,
            relay: key(b"relay")?,
            nonce: key(b"nonce")?,
        })
    }
}

fn unusable(_: anyhow::Error) -> io::Error {
    invalid("no key can be made with the other end")
}

#[cfg(test)]
mod tests {
    use super::*;
    use tokio::io::{duplex, AsyncReadExt};

    const NAME: &str = "eu1.example.net";
    const LONGEST: usize = 600;

    fn key() -> Identity {
        Identity::from_seed(&[4; 32]).unwrap()
    }

    async fn agreed() -> (Seal, Seal) {
        let (mut server, mut relay) = duplex(8192);
        let answering = async {
            let mut greeting = [0; GREETING.len()];
            relay.read_exact(&mut greeting).await.unwrap();
            Seal::answer(&mut relay, (NAME, &key())).await.unwrap()
        };
        let known = key().public();
        let offering = async { Seal::offer(&mut server, (NAME, &known)).await.unwrap() };
        let ((server, ours), (relay, theirs)) = tokio::join!(offering, answering);
        assert_eq!(ours, theirs);
        (server, relay)
    }

    fn changed(sealed: &[u8], at: usize) -> Vec<u8> {
        let mut sealed = sealed.to_vec();
        sealed[at] ^= 1;
        sealed
    }

    #[tokio::test]
    async fn each_end_hears_what_the_other_says_in_the_order_it_was_said() {
        let (mut server, mut relay) = agreed().await;

        let said = [server.seal(b"one").unwrap(), server.seal(b"two").unwrap()].concat();
        let back = relay.seal(b"three").unwrap();

        let mut said = &said[..];
        assert!(relay
            .hear(&mut said, LONGEST)
            .await
            .unwrap()
            .starts_with(b"one\0"));
        assert!(relay
            .hear(&mut said, LONGEST)
            .await
            .unwrap()
            .starts_with(b"two\0"));
        let heard = server.hear(&mut &back[..], LONGEST).await.unwrap();
        assert!(heard.starts_with(b"three\0"));
    }

    #[tokio::test]
    async fn what_was_changed_left_out_sent_again_or_sent_back_is_refused() {
        let (mut server, mut relay) = agreed().await;
        let first = server.seal(b"one").unwrap();
        let second = server.seal(b"two").unwrap();

        for refused in [
            &changed(&first, 2),
            &changed(&first, first.len() - 1),
            &second,
        ] {
            assert!(relay.hear(&mut &refused[..], LONGEST).await.is_err());
        }
        assert!(server.hear(&mut &first[..], LONGEST).await.is_err());

        let (mut server, mut relay) = agreed().await;
        let once = server.seal(b"one").unwrap();
        relay.hear(&mut &once[..], LONGEST).await.unwrap();
        assert!(relay.hear(&mut &once[..], LONGEST).await.is_err());
    }

    #[tokio::test]
    async fn an_offer_no_key_can_be_made_of_is_refused() {
        let (mut server, mut relay) = duplex(8192);
        server.write_all(&[0xff; OFFER_LEN]).await.unwrap();

        let refused = Seal::answer(&mut relay, (NAME, &key())).await.err();

        assert_eq!(refused.unwrap().kind(), io::ErrorKind::InvalidData);
    }

    #[tokio::test]
    async fn how_long_a_message_is_shows_to_the_nearest_block_only() {
        let (mut server, mut relay) = agreed().await;

        let short = server.seal(b"max").unwrap();
        let long = server.seal(&[b'm'; BLOCK]).unwrap();
        let too_long = server.seal(&[b'm'; LONGEST + BLOCK]).unwrap();

        assert_eq!(short.len(), long.len());
        assert!(relay.hear(&mut &too_long[..], LONGEST).await.is_err());
    }

    #[test]
    fn the_keys_are_those_another_program_makes_of_the_same_bytes() {
        let keys = Keys::of(&[1; 32], &[b"an offer", b"an answer"]).unwrap();

        let made = [keys.server, keys.relay, keys.nonce]
            .map(|key| key.map(|byte| format!("{byte:02x}")).concat());
        let expected = [
            "013935ebea4b04aaece45c29171732c971014bed8805e1ffad4997f8f75d6dc4",
            "39a5fef7b86f46c9ff608559b90a48205a82f0f724829ff6d43867b3de09482d",
            "17343fc03299683d75b8194c2b726a43a3240d537b9873fcf31138038ded6e83",
        ];
        assert_eq!(made, expected);
    }

    #[tokio::test]
    async fn two_connections_never_have_the_same_keys() {
        let (mut one, _) = agreed().await;
        let (_, mut other) = agreed().await;

        let said = one.seal(b"one").unwrap();

        assert!(other.hear(&mut &said[..], LONGEST).await.is_err());
    }

    #[tokio::test]
    async fn an_answer_that_changed_on_the_way_or_another_relays_is_refused() {
        for (name, at) in [(NAME, Some(0)), (NAME, Some(ANSWER_LEN - 1)), ("eu2", None)] {
            let (mut server, mut stream) = duplex(8192);
            let answering = async {
                let mut offer = [0; GREETING.len() + OFFER_LEN];
                stream.read_exact(&mut offer).await.unwrap();
                let mut said = &offer[GREETING.len()..];
                let mut both = tokio::io::join(&mut said, Vec::new());
                Seal::answer(&mut both, (name, &key())).await.unwrap();
                let answer = both.into_inner().1;
                let answer = at.map_or(answer.clone(), |at| changed(&answer, at));
                stream.write_all(&answer).await.unwrap();
            };
            let known = key().public();
            let offering = Seal::offer(&mut server, (NAME, &known));

            let (offered, ()) = tokio::join!(offering, answering);

            assert_eq!(offered.err().unwrap().kind(), io::ErrorKind::InvalidData);
        }
    }
}
