//! A provider's published signing keys, and the check of one signature
//! against them.

use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use base64::Engine;
use p256::ecdsa::signature::Verifier;
use rsa::sha2::Sha256;
use rsa::traits::PublicKeyParts;
use rsa::{BoxedUint, PublicKey};
use serde::Deserialize;

const MIN_RSA_BITS: usize = 2048;
const MAX_RSA_BITS: usize = 4096;

/// The algorithms an ID token may be signed with. The list is closed: `none`
/// and the HMAC family never parse, whatever a provider advertises.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Algorithm {
    Rs256,
    Es256,
    Es384,
    EdDsa,
}

kroma_module_wire::spellings! {
    Algorithm: as_str, pub parse {
        Rs256 => "RS256",
        Es256 => "ES256",
        Es384 => "ES384",
        EdDsa => "EdDSA",
    }
}

impl Algorithm {
    fn key_type(self) -> &'static str {
        match self {
            Algorithm::Rs256 => "RSA",
            Algorithm::Es256 | Algorithm::Es384 => "EC",
            Algorithm::EdDsa => "OKP",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SignatureError {
    /// No published key could have made this signature.
    UnknownKey,
    Invalid,
}

#[derive(Debug, Clone, Deserialize)]
struct Jwk {
    kty: String,
    kid: Option<String>,
    #[serde(rename = "use")]
    usage: Option<String>,
    alg: Option<String>,
    n: Option<String>,
    e: Option<String>,
    crv: Option<String>,
    x: Option<String>,
    y: Option<String>,
}

impl Jwk {
    fn signs(&self, alg: Algorithm, kid: Option<&str>) -> bool {
        self.kty == alg.key_type()
            && self.usage.as_deref().is_none_or(|usage| usage == "sig")
            && self.alg.as_deref().is_none_or(|own| own == alg.as_str())
            && kid.is_none_or(|kid| self.kid.as_deref() == Some(kid))
    }

    fn accepts(&self, alg: Algorithm, signed: &[u8], signature: &[u8]) -> bool {
        let accepted = match alg {
            Algorithm::Rs256 => self.accepts_rs256(signed, signature),
            Algorithm::Es256 => self.accepts_es256(signed, signature),
            Algorithm::Es384 => self.accepts_es384(signed, signature),
            Algorithm::EdDsa => self.accepts_eddsa(signed, signature),
        };
        accepted.is_some()
    }

    fn accepts_rs256(&self, signed: &[u8], signature: &[u8]) -> Option<()> {
        let n = BoxedUint::from_be_slice_vartime(&decoded(&self.n)?);
        let e = BoxedUint::from_be_slice_vartime(&decoded(&self.e)?);
        let key = PublicKey::new_with_size_limits(n, e, PublicKey::MIN_SIZE..=MAX_RSA_BITS).ok()?;
        if key.size() * 8 < MIN_RSA_BITS {
            return None;
        }
        key.pkcs1v15_verify::<Sha256>(signed, signature).ok()
    }

    fn accepts_es256(&self, signed: &[u8], signature: &[u8]) -> Option<()> {
        self.on_curve("P-256")?;
        let (x, y) = (coordinate(&self.x)?, coordinate(&self.y)?);
        let point = p256::EncodedPoint::from_affine_coordinates(&x.into(), &y.into(), false);
        let key = p256::ecdsa::VerifyingKey::from_encoded_point(&point).ok()?;
        let signature = p256::ecdsa::Signature::from_slice(signature).ok()?;
        key.verify(signed, &signature).ok()
    }

    fn accepts_es384(&self, signed: &[u8], signature: &[u8]) -> Option<()> {
        const COORDINATE: usize = 48;
        self.on_curve("P-384")?;
        let (x, y) = (decoded(&self.x)?, decoded(&self.y)?);
        if x.len() != COORDINATE || y.len() != COORDINATE {
            return None;
        }
        let point = [&[0x04][..], &x, &y].concat();
        ring::signature::UnparsedPublicKey::new(&ring::signature::ECDSA_P384_SHA384_FIXED, point)
            .verify(signed, signature)
            .ok()
    }

    fn accepts_eddsa(&self, signed: &[u8], signature: &[u8]) -> Option<()> {
        self.on_curve("Ed25519")?;
        let key = decoded(&self.x)?;
        ring::signature::UnparsedPublicKey::new(&ring::signature::ED25519, key)
            .verify(signed, signature)
            .ok()
    }

    fn on_curve(&self, curve: &str) -> Option<()> {
        (self.crv.as_deref() == Some(curve)).then_some(())
    }
}

fn decoded(field: &Option<String>) -> Option<Vec<u8>> {
    URL_SAFE_NO_PAD.decode(field.as_deref()?.trim_end_matches('=')).ok()
}

fn coordinate(field: &Option<String>) -> Option<[u8; 32]> {
    decoded(field)?.try_into().ok()
}

/// The key set a provider serves at its `jwks_uri`.
#[derive(Debug, Clone, Default)]
pub struct KeySet {
    keys: Vec<Jwk>,
}

impl KeySet {
    /// A key this server cannot use (another type, a field missing) is skipped
    /// and not an error: providers publish encryption keys in the same set.
    pub fn parse(body: &[u8]) -> Option<KeySet> {
        #[derive(Deserialize)]
        struct Document {
            keys: Vec<serde_json::Value>,
        }
        let document: Document = serde_json::from_slice(body).ok()?;
        Some(KeySet {
            keys: document
                .keys
                .into_iter()
                .filter_map(|key| serde_json::from_value(key).ok())
                .collect(),
        })
    }

    /// Whether `signature` over `signed` was made by one of these keys. A token
    /// that names its key is checked against that key alone.
    pub fn verify(
        &self,
        alg: Algorithm,
        kid: Option<&str>,
        signed: &[u8],
        signature: &[u8],
    ) -> Result<(), SignatureError> {
        let mut candidates = self.keys.iter().filter(|key| key.signs(alg, kid)).peekable();
        if candidates.peek().is_none() {
            return Err(SignatureError::UnknownKey);
        }
        if candidates.any(|key| key.accepts(alg, signed, signature)) {
            Ok(())
        } else {
            Err(SignatureError::Invalid)
        }
    }
}
