use anyhow::{anyhow, Context, Result};
use aws_lc_rs::agreement::{agree_ephemeral, EphemeralPrivateKey, UnparsedPublicKey, X25519};
use aws_lc_rs::digest::{digest, SHA3_256};
use aws_lc_rs::kem::{EncapsulationKey, ML_KEM_768};
use aws_lc_rs::rand::SystemRandom;

use crate::{decode, encode, SealKey};

const ML_KEM_PUBLIC_LEN: usize = 1184;
const X25519_LEN: usize = 32;

// draft-connolly-cfrg-xwing-kem §5.3.
const XWING_LABEL: &[u8] = br"\.//^\";

/// What a key is agreed for. A key agreed for one channel opens nothing on
/// another.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Channel {
    Push,
}

impl Channel {
    pub(crate) fn as_str(self) -> &'static str {
        match self {
            Channel::Push => "push",
        }
    }
}

/// The server's half: the key to seal with, and the ciphertext the client
/// reaches the same key from.
pub struct Agreement {
    pub key: SealKey,
    pub ciphertext: String,
}

/// Answers a client's offer, its X-Wing public key in base64url.
pub fn agree(offer: &str, channel: Channel) -> Result<Agreement> {
    let offer = decode(offer)?;
    let (ml_kem, x25519) = offer
        .split_at_checked(ML_KEM_PUBLIC_LEN)
        .filter(|(_, x25519)| x25519.len() == X25519_LEN)
        .context("the offer is not an X-Wing public key")?;

    let (ml_kem_ciphertext, ml_kem_secret) = EncapsulationKey::new(&ML_KEM_768, ml_kem)
        .map_err(|_| anyhow!("the offer holds no ML-KEM-768 key"))?
        .encapsulate()
        .map_err(|_| anyhow!("ML-KEM encapsulation failed"))?;
    let (x25519_ciphertext, x25519_secret) = x25519_exchange(x25519)?;

    let secret = combine(&[
        ml_kem_secret.as_ref(),
        &x25519_secret,
        &x25519_ciphertext,
        x25519,
    ]);
    Ok(Agreement {
        key: SealKey::derive(&secret, channel)?,
        ciphertext: encode([ml_kem_ciphertext.as_ref(), &x25519_ciphertext].concat()),
    })
}

fn x25519_exchange(peer: &[u8]) -> Result<(Vec<u8>, Vec<u8>)> {
    let ephemeral = EphemeralPrivateKey::generate(&X25519, &SystemRandom::new())
        .map_err(|_| anyhow!("making an X25519 key failed"))?;
    let public = ephemeral
        .compute_public_key()
        .map_err(|_| anyhow!("making an X25519 key failed"))?;
    let peer = UnparsedPublicKey::new(&X25519, peer);
    let refused = anyhow!("the offer holds no usable X25519 key");
    let secret = agree_ephemeral(ephemeral, peer, refused, |secret| Ok(secret.to_vec()))?;
    Ok((public.as_ref().to_vec(), secret))
}

pub(crate) fn combine(parts: &[&[u8]; 4]) -> Vec<u8> {
    let transcript = [parts.concat().as_slice(), XWING_LABEL].concat();
    digest(&SHA3_256, &transcript).as_ref().to_vec()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::testing::Client;
    use crate::vectors::vectors;

    #[test]
    fn both_ends_reach_the_same_key() {
        let client = Client::default();

        let agreed = agree(&client.offer(), Channel::Push).unwrap();

        assert_eq!(client.accept(&agreed.ciphertext), agreed.key);
    }

    #[test]
    fn two_answers_to_one_offer_are_two_keys() {
        let offer = Client::default().offer();

        let first = agree(&offer, Channel::Push).unwrap();
        let second = agree(&offer, Channel::Push).unwrap();

        assert_ne!(first.key, second.key);
        assert_ne!(first.ciphertext, second.ciphertext);
    }

    #[test]
    fn the_published_x_wing_secret_derives_the_clients_key() {
        let secret = decode(&vectors("/sharedSecret")).unwrap();

        let key = SealKey::derive(&secret, Channel::Push).unwrap();

        let expected = [
            decode(&vectors("/key/key")).unwrap(),
            decode(&vectors("/key/id")).unwrap(),
        ];
        assert_eq!(key.to_stored(), encode(expected.concat()));
    }

    #[test]
    fn a_clients_real_offer_is_answered() {
        let agreed = agree(&vectors("/publicKey"), Channel::Push).unwrap();

        assert_eq!(agreed.ciphertext.len(), vectors("/ciphertext").len());
    }

    #[test]
    fn an_offer_that_is_no_x_wing_key_is_refused() {
        let offer = Client::default().offer();
        let low_order_point = [decode(&offer).unwrap()[..ML_KEM_PUBLIC_LEN].to_vec(), vec![0; 32]];
        let not_ml_kem = [vec![0xff; ML_KEM_PUBLIC_LEN], vec![9; 32]];

        for refused in [
            String::new(),
            "not base64!".into(),
            offer[..offer.len() - 4].to_string(),
            format!("{offer}AAAA"),
            encode(low_order_point.concat()),
            encode(not_ml_kem.concat()),
        ] {
            assert!(agree(&refused, Channel::Push).is_err(), "{refused:.12}");
        }
    }
}
