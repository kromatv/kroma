//! X-Wing (draft-connolly-cfrg-xwing-kem): X25519 and ML-KEM-768 together, so
//! the secret holds for as long as either of them does.

use anyhow::{anyhow, Context, Result};
use aws_lc_rs::agreement::{
    agree, agree_ephemeral, EphemeralPrivateKey, PrivateKey, UnparsedPublicKey, X25519,
};
use aws_lc_rs::digest::{digest, SHA3_256};
use aws_lc_rs::kem::{Ciphertext, DecapsulationKey, EncapsulationKey, ML_KEM_768};
use aws_lc_rs::rand::SystemRandom;

const ML_KEM_PUBLIC_LEN: usize = 1184;
const ML_KEM_CIPHERTEXT_LEN: usize = 1088;
const X25519_LEN: usize = 32;
const SECRET_LEN: usize = 32;

// §5.3 of the draft.
const LABEL: &[u8] = br"\.//^\";

/// How long an offer is.
pub const OFFER_LEN: usize = ML_KEM_PUBLIC_LEN + X25519_LEN;
/// How long the answer to one is.
pub const ANSWER_LEN: usize = ML_KEM_CIPHERTEXT_LEN + X25519_LEN;

/// What both ends reach, and nobody who only saw the offer and the answer.
pub type Secret = [u8; SECRET_LEN];

/// The key pair of the end that speaks first. Its public half is the offer.
pub struct Offer {
    ml_kem: DecapsulationKey,
    x25519: PrivateKey,
    public: Vec<u8>,
}

impl Offer {
    pub fn make() -> Result<Self> {
        let refused = |_| anyhow!("making an X-Wing key failed");
        let ml_kem = DecapsulationKey::generate(&ML_KEM_768).map_err(refused)?;
        let x25519 = PrivateKey::generate(&X25519).map_err(refused)?;
        let of_ml_kem = ml_kem
            .encapsulation_key()
            .and_then(|key| key.key_bytes())
            .map_err(refused)?;
        let of_x25519 = x25519.compute_public_key().map_err(refused)?;
        let public = [of_ml_kem.as_ref(), of_x25519.as_ref()].concat();
        Ok(Self {
            ml_kem,
            x25519,
            public,
        })
    }

    /// What the other end is sent.
    pub fn public(&self) -> &[u8] {
        &self.public
    }

    /// The secret the other end reached when it made `answer`. An answer that
    /// was made for another offer gives a secret nobody holds.
    pub fn open(&self, answer: &[u8]) -> Result<Secret> {
        let (ml_kem, x25519) = split(answer, ML_KEM_CIPHERTEXT_LEN)
            .context("the answer is not an X-Wing ciphertext")?;
        let of_ml_kem = self
            .ml_kem
            .decapsulate(Ciphertext::from(ml_kem))
            .map_err(|_| anyhow!("ML-KEM decapsulation failed"))?;
        let peer = UnparsedPublicKey::new(&X25519, x25519);
        let refused = anyhow!("the answer holds no usable X25519 key");
        let of_x25519 = agree(&self.x25519, peer, refused, |secret| Ok(secret.to_vec()))?;
        combine([
            of_ml_kem.as_ref(),
            &of_x25519,
            x25519,
            &self.public[ML_KEM_PUBLIC_LEN..],
        ])
    }
}

/// Answers an offer: what to send back, and the secret both ends then hold.
pub fn answer(offer: &[u8]) -> Result<(Vec<u8>, Secret)> {
    let (ml_kem, x25519) =
        split(offer, ML_KEM_PUBLIC_LEN).context("the offer is not an X-Wing public key")?;
    let (of_ml_kem, ml_kem_secret) = EncapsulationKey::new(&ML_KEM_768, ml_kem)
        .map_err(|_| anyhow!("the offer holds no ML-KEM-768 key"))?
        .encapsulate()
        .map_err(|_| anyhow!("ML-KEM encapsulation failed"))?;
    let (of_x25519, x25519_secret) = x25519_exchange(x25519)?;
    let secret = combine([ml_kem_secret.as_ref(), &x25519_secret, &of_x25519, x25519])?;
    Ok(([of_ml_kem.as_ref(), &of_x25519].concat(), secret))
}

fn split(bytes: &[u8], ml_kem_len: usize) -> Option<(&[u8], &[u8])> {
    bytes
        .split_at_checked(ml_kem_len)
        .filter(|(_, x25519)| x25519.len() == X25519_LEN)
}

fn x25519_exchange(peer: &[u8]) -> Result<(Vec<u8>, Vec<u8>)> {
    let refused = |_| anyhow!("making an X25519 key failed");
    let ephemeral =
        EphemeralPrivateKey::generate(&X25519, &SystemRandom::new()).map_err(refused)?;
    let public = ephemeral.compute_public_key().map_err(refused)?;
    let peer = UnparsedPublicKey::new(&X25519, peer);
    let unusable = anyhow!("the offer holds no usable X25519 key");
    let secret = agree_ephemeral(ephemeral, peer, unusable, |secret| Ok(secret.to_vec()))?;
    Ok((public.as_ref().to_vec(), secret))
}

fn combine(parts: [&[u8]; 4]) -> Result<Secret> {
    let transcript = [parts.concat().as_slice(), LABEL].concat();
    let secret = digest(&SHA3_256, &transcript);
    Ok(secret.as_ref().try_into()?)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn both_ends_reach_the_same_secret() {
        let offer = Offer::make().unwrap();

        let (answer, secret) = answer(offer.public()).unwrap();

        assert_eq!(offer.public().len(), OFFER_LEN);
        assert_eq!(answer.len(), ANSWER_LEN);
        assert_eq!(offer.open(&answer).unwrap(), secret);
    }

    #[test]
    fn an_answer_to_another_offer_or_one_that_changed_gives_another_secret() {
        let offer = Offer::make().unwrap();
        let (answer, secret) = answer(offer.public()).unwrap();

        for at in [0, ML_KEM_CIPHERTEXT_LEN] {
            let mut changed = answer.clone();
            changed[at] ^= 1;
            assert_ne!(offer.open(&changed).unwrap(), secret, "{at}");
        }
        assert_ne!(Offer::make().unwrap().open(&answer).unwrap(), secret);
    }

    #[test]
    fn an_answer_that_is_no_x_wing_ciphertext_is_refused() {
        let offer = Offer::make().unwrap();
        let low_order_point = [vec![7; ML_KEM_CIPHERTEXT_LEN], vec![0; X25519_LEN]].concat();

        for refused in [
            vec![],
            vec![7; ANSWER_LEN - 1],
            vec![7; ANSWER_LEN + 1],
            low_order_point,
        ] {
            assert!(offer.open(&refused).is_err(), "{}", refused.len());
        }
    }
}
