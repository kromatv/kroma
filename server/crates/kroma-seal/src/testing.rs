//! The client's side of the agreement. Nothing on a server opens a seal, so
//! this is compiled for tests alone.

use anyhow::{anyhow, Context, Result};
use aws_lc_rs::aead::{Aad, Nonce, RandomizedNonceKey, AES_256_GCM};

use crate::xwing::Offer;
use crate::{decode, encode, Channel, SealKey};

/// A client that offers a key and opens what is sealed for it.
pub struct Client(Offer);

impl Default for Client {
    fn default() -> Self {
        Self(Offer::make().unwrap())
    }
}

impl Client {
    /// The public key it sends the server.
    pub fn offer(&self) -> String {
        encode(self.0.public())
    }

    /// The key it reaches from the server's answer.
    pub fn accept(&self, ciphertext: &str) -> SealKey {
        let secret = self.0.open(&decode(ciphertext).unwrap()).unwrap();
        SealKey::derive(&secret, Channel::Push).unwrap()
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
