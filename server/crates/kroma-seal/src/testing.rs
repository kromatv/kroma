//! The client's side of the agreement. Nothing on a server opens a seal, so
//! this is compiled for tests alone.

use anyhow::{anyhow, Context, Result};
use aws_lc_rs::aead::{Aad, Nonce, RandomizedNonceKey, AES_256_GCM};
use aws_lc_rs::agreement::{agree, PrivateKey, UnparsedPublicKey, X25519};
use aws_lc_rs::kem::{Ciphertext, DecapsulationKey, ML_KEM_768};

use crate::agree::combine;
use crate::{decode, encode, Channel, SealKey};

/// A client that offers a key and opens what is sealed for it.
pub struct Client {
    ml_kem: DecapsulationKey,
    x25519: PrivateKey,
}

impl Default for Client {
    fn default() -> Self {
        Self {
            ml_kem: DecapsulationKey::generate(&ML_KEM_768).unwrap(),
            x25519: PrivateKey::generate(&X25519).unwrap(),
        }
    }
}

impl Client {
    /// The public key it sends the server.
    pub fn offer(&self) -> String {
        let ml_kem = self.ml_kem.encapsulation_key().unwrap().key_bytes().unwrap();
        encode([ml_kem.as_ref(), &self.x25519_public()].concat())
    }

    /// The key it reaches from the server's answer.
    pub fn accept(&self, ciphertext: &str) -> SealKey {
        let ciphertext = decode(ciphertext).unwrap();
        let (ml_kem, x25519) = ciphertext.split_last_chunk::<32>().unwrap();
        let ml_kem = self.ml_kem.decapsulate(Ciphertext::from(ml_kem)).unwrap();
        let peer = UnparsedPublicKey::new(&X25519, x25519);
        let shared = agree(&self.x25519, peer, anyhow!("no shared secret"), |s| {
            Ok(s.to_vec())
        })
        .unwrap();
        let secret = combine(&[ml_kem.as_ref(), &shared, x25519, &self.x25519_public()]);
        SealKey::derive(&secret, Channel::Push).unwrap()
    }

    fn x25519_public(&self) -> Vec<u8> {
        self.x25519.compute_public_key().unwrap().as_ref().to_vec()
    }
}

/// What `sealed` says to whoever holds `key`, without its padding.
pub fn open(key: &SealKey, sealed: &str) -> Result<String> {
    let (header, blob) = sealed.rsplit_once('.').context("no blob")?;
    let mut blob = decode(blob)?;
    let (nonce, text) = blob.split_first_chunk_mut::<12>().context("no nonce")?;
    let key = RandomizedNonceKey::new(&AES_256_GCM, &decode(&key.to_stored())?[..32])
        .map_err(|_| anyhow!("bad key"))?;
    let opened = key
        .open_in_place(Nonce::from(&*nonce), Aad::from(header), text)
        .map_err(|_| anyhow!("does not open"))?;
    Ok(std::str::from_utf8(opened)?.trim_end().to_string())
}
