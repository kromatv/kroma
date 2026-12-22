use std::fmt;
use std::str::FromStr;

use anyhow::{anyhow, Context, Error, Result};
use aws_lc_rs::signature::{Ed25519KeyPair, KeyPair, UnparsedPublicKey, ED25519};
use serde::{Deserialize, Serialize};

use crate::message::message;
use crate::{decode, encode, Purpose};

const PUBLIC_LEN: usize = 32;

/// An Ed25519 key that signs for a server, a relay or the licence service.
/// `Debug` prints its public half only.
pub struct Identity(Ed25519KeyPair);

impl Identity {
    /// The key a 32-byte seed stands for. The seed is the whole secret.
    pub fn from_seed(seed: &[u8]) -> Result<Self> {
        Ed25519KeyPair::from_seed_unchecked(seed)
            .map(Self)
            .map_err(|_| anyhow!("an Ed25519 seed is 32 bytes"))
    }

    pub fn public(&self) -> PublicKey {
        let mut bytes = [0; PUBLIC_LEN];
        bytes.copy_from_slice(self.0.public_key().as_ref());
        PublicKey(bytes)
    }

    /// Signs `parts` for `purpose`, in base64url.
    pub fn sign(&self, purpose: Purpose, parts: &[&[u8]]) -> String {
        encode(self.0.sign(&message(purpose, parts)))
    }

    /// A server's answer to the `challenge` of the relay named `relay`. It is
    /// worth nothing to another relay.
    pub fn answer(&self, relay: &str, challenge: &[u8]) -> String {
        self.sign(Purpose::Relay, &[relay.as_bytes(), challenge])
    }
}

impl fmt::Debug for Identity {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_tuple("Identity").field(&self.public()).finish()
    }
}

/// The public half of an [`Identity`], written in base64url.
#[derive(Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(try_from = "String", into = "String")]
pub struct PublicKey([u8; PUBLIC_LEN]);

impl PublicKey {
    pub fn as_bytes(&self) -> &[u8; PUBLIC_LEN] {
        &self.0
    }

    /// Whether `signature` was made by this key, for `purpose`, over `parts`.
    pub fn verify(&self, purpose: Purpose, parts: &[&[u8]], signature: &str) -> Result<()> {
        UnparsedPublicKey::new(&ED25519, self.0)
            .verify(&message(purpose, parts), &decode(signature)?)
            .map_err(|_| anyhow!("the signature does not match"))
    }
}

impl FromStr for PublicKey {
    type Err = Error;

    fn from_str(text: &str) -> Result<Self> {
        decode(text)?
            .try_into()
            .ok()
            .map(Self)
            .context("a public key is 32 bytes")
    }
}

impl TryFrom<String> for PublicKey {
    type Error = Error;

    fn try_from(text: String) -> Result<Self> {
        text.parse()
    }
}

impl From<PublicKey> for String {
    fn from(key: PublicKey) -> Self {
        key.to_string()
    }
}

impl fmt::Display for PublicKey {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(&encode(self.0))
    }
}

impl fmt::Debug for PublicKey {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "PublicKey({self})")
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::vectors::{identity, text};

    #[test]
    fn a_signature_holds_for_its_purpose_and_its_parts_only() {
        let server = identity("server");
        let signature = server.sign(Purpose::Plus, &[b"hello"]);

        let public = server.public();

        assert!(public
            .verify(Purpose::Plus, &[b"hello"], &signature)
            .is_ok());
        assert!(public
            .verify(Purpose::Relay, &[b"hello"], &signature)
            .is_err());
        assert!(public
            .verify(Purpose::Plus, &[b"hallo"], &signature)
            .is_err());
        assert!(public.verify(Purpose::Plus, &[b"hello"], "AAAA").is_err());
        assert!(identity("issuer")
            .public()
            .verify(Purpose::Plus, &[b"hello"], &signature)
            .is_err());
    }

    #[test]
    fn a_name_is_asked_for_as_the_licence_service_reads_it() {
        let payload = text("/name/payload");

        let signature = identity("server").sign(Purpose::Name, &[payload.as_bytes()]);

        assert_eq!(signature, text("/name/signature"));
    }

    #[test]
    fn a_seed_of_another_length_is_refused() {
        assert!(Identity::from_seed(&[7; 31]).is_err());
        assert!(Identity::from_seed(&[7; 33]).is_err());
    }

    #[test]
    fn a_public_key_reads_back_from_its_text() {
        let public = identity("server").public();

        assert_eq!(public.to_string(), text("/server/public"));
        assert_eq!(public.to_string().parse::<PublicKey>().unwrap(), public);
        assert_eq!(encode(public.as_bytes()), text("/server/public"));
        assert!("AAAA".parse::<PublicKey>().is_err());
        assert!("not base64!".parse::<PublicKey>().is_err());
    }

    #[test]
    fn printing_an_identity_shows_its_public_half_only() {
        let shown = format!("{:?}", identity("server"));

        assert_eq!(
            shown,
            format!("Identity(PublicKey({}))", text("/server/public"))
        );
    }
}
