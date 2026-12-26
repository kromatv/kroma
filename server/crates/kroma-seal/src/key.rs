use std::fmt;

use anyhow::{Context, Result};
use aws_lc_rs::aead::{Aad, RandomizedNonceKey, AES_256_GCM};
use aws_lc_rs::hkdf::{KeyType, Salt, HKDF_SHA256};

use crate::{decode, encode, Channel};

const SALT: &[u8] = b"kroma.seal.v1";
const VERSION: &str = "v1";
const KEY_LEN: usize = 32;
const ID_LEN: usize = 8;
const BLOCK: usize = 256;

/// The symmetric key a client and this server agreed on. `Debug` names it by
/// its id and never prints the key.
#[derive(Clone, PartialEq, Eq)]
pub struct SealKey {
    id: [u8; ID_LEN],
    key: [u8; KEY_LEN],
}

struct Okm;

impl KeyType for Okm {
    fn len(&self) -> usize {
        KEY_LEN + ID_LEN
    }
}

impl SealKey {
    pub(crate) fn derive(secret: &[u8], channel: Channel) -> Result<Self> {
        let mut okm = [0u8; KEY_LEN + ID_LEN];
        let refused = "deriving the seal key failed";
        Salt::new(HKDF_SHA256, SALT)
            .extract(secret)
            .expand(&[channel.as_str().as_bytes()], Okm)
            .and_then(|okm_of| okm_of.fill(&mut okm))
            .context(refused)?;
        Self::from_bytes(&okm)
    }

    fn from_bytes(bytes: &[u8]) -> Result<Self> {
        let (key, id) = bytes
            .split_first_chunk::<KEY_LEN>()
            .context("a seal key is 40 bytes")?;
        Ok(Self {
            key: *key,
            id: id.try_into().context("a seal key is 40 bytes")?,
        })
    }

    /// Reads what [`SealKey::to_stored`] wrote.
    pub fn from_stored(text: &str) -> Result<Self> {
        Self::from_bytes(&decode(text)?)
    }

    /// The whole key as text, for this server's own database and nowhere else.
    pub fn to_stored(&self) -> String {
        encode([self.key.as_slice(), &self.id].concat())
    }

    /// Seals JSON text. Spaces, which JSON ignores, pad it first, so a relay
    /// learns its length only to the nearest 256 bytes.
    pub fn seal(&self, json: &str) -> Result<String> {
        let header = format!("{VERSION}.{}", encode(self.id));
        let mut text = json.as_bytes().to_vec();
        text.resize(text.len().next_multiple_of(BLOCK), b' ');
        let refused = "sealing failed";
        let nonce = RandomizedNonceKey::new(&AES_256_GCM, &self.key)
            .and_then(|key| key.seal_in_place_append_tag(Aad::from(&header), &mut text))
            .context(refused)?;
        let blob = [nonce.as_ref().as_slice(), &text].concat();
        Ok(format!("{header}.{}", encode(blob)))
    }
}

impl fmt::Debug for SealKey {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "SealKey({})", encode(self.id))
    }
}

/// How long [`SealKey::seal`]'s text is for `json_len` bytes of JSON.
pub const fn sealed_len(json_len: usize) -> usize {
    const HEADER: usize = VERSION.len() + 1 + 11 + 1;
    const NONCE_AND_TAG: usize = 12 + 16;
    let blob = json_len.next_multiple_of(BLOCK) + NONCE_AND_TAG;
    HEADER + (blob * 4).div_ceil(3)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::testing::open;
    use crate::vectors::vectors;

    fn key() -> SealKey {
        SealKey::derive(b"a shared secret", Channel::Push).unwrap()
    }

    #[test]
    fn a_key_comes_back_from_its_stored_text() {
        assert_eq!(SealKey::from_stored(&key().to_stored()).unwrap(), key());
    }

    #[test]
    fn text_that_is_not_a_stored_key_is_refused() {
        for text in ["", "not base64!", &encode([0; 39]), &encode([0; 41])] {
            assert!(SealKey::from_stored(text).is_err(), "{text}");
        }
    }

    #[test]
    fn debug_names_the_key_without_printing_it() {
        let shown = format!("{:?}", key());

        assert_eq!(shown, format!("SealKey({})", encode(key().id)));
    }

    #[test]
    fn the_client_opens_what_the_server_seals() {
        let json = r#"{"title":"Dune"}"#;

        let sealed = key().seal(json).unwrap();

        assert_eq!(open(&key(), &sealed).unwrap(), json);
    }

    #[test]
    fn the_shared_vector_opens() {
        let stored = [
            decode(&vectors("/key/key")).unwrap(),
            decode(&vectors("/key/id")).unwrap(),
        ];

        let key = SealKey::from_stored(&encode(stored.concat())).unwrap();

        assert_eq!(open(&key, &vectors("/sealed")).unwrap(), vectors("/json"));
    }

    #[test]
    fn a_short_and_a_long_title_seal_to_the_same_length() {
        let short = key().seal(r#"{"title":"Up"}"#).unwrap();
        let long = key().seal(r#"{"title":"The Lord of the Rings"}"#).unwrap();

        assert_eq!(short.len(), long.len());
    }

    #[test]
    fn the_same_text_never_seals_the_same_way_twice() {
        assert_ne!(key().seal("{}").unwrap(), key().seal("{}").unwrap());
    }

    #[test]
    fn the_length_is_known_before_sealing() {
        for len in [0, 1, 255, 256, 257, 2816] {
            let sealed = key().seal(&" ".repeat(len)).unwrap();

            assert_eq!(sealed.len(), sealed_len(len), "{len}");
        }
    }
}
