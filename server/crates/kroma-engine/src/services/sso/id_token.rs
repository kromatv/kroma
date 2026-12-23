//! Verifying an ID token: its signature, then every claim that says who it is
//! for and when (OpenID Connect Core 1.0, section 3.1.3.7).

use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use base64::Engine;
use serde::Deserialize;
use serde_json::{Map, Value};

use super::keys::{Algorithm, KeySet, SignatureError};

const MAX_TOKEN_BYTES: usize = 64 * 1024;
const MAX_SUBJECT_BYTES: usize = 255;
pub const CLOCK_SKEW_SECS: i64 = 60;

/// What a token must say to be this sign-in's.
pub struct Expected<'a> {
    pub issuer: &'a str,
    pub client_id: &'a str,
    pub nonce: &'a str,
    pub now: i64,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum TokenError {
    Malformed,
    /// Signed with anything but RS256 or ES256.
    Algorithm,
    /// Names a key the provider does not publish. Worth one refetch of the
    /// keys: the provider may have rotated them.
    UnknownKey,
    Signature,
    Issuer,
    Audience,
    Expired,
    NotYetValid,
    Nonce,
    Subject,
}

/// A token that passed every check.
#[derive(Debug, Clone, PartialEq)]
pub struct Verified {
    pub subject: String,
    pub claims: Map<String, Value>,
}

#[derive(Deserialize)]
struct Header {
    alg: String,
    kid: Option<String>,
    crit: Option<Value>,
}

struct Segments<'a> {
    header: &'a str,
    payload: &'a str,
    signature: &'a str,
    signed: &'a str,
}

impl<'a> Segments<'a> {
    fn of(token: &'a str) -> Option<Self> {
        let (signed, signature) = token.rsplit_once('.')?;
        let (header, payload) = signed.split_once('.')?;
        let whole = token.len() <= MAX_TOKEN_BYTES && !payload.contains('.');
        whole.then_some(Self {
            header,
            payload,
            signature,
            signed,
        })
    }
}

pub fn verify(token: &str, keys: &KeySet, expected: &Expected) -> Result<Verified, TokenError> {
    let segments = Segments::of(token).ok_or(TokenError::Malformed)?;
    check_signature(&segments, keys)?;
    let claims: Map<String, Value> = json_segment(segments.payload)?;
    check_claims(&claims, expected)?;
    let subject = subject_of(&claims).ok_or(TokenError::Subject)?.to_string();
    Ok(Verified { subject, claims })
}

fn check_signature(segments: &Segments<'_>, keys: &KeySet) -> Result<(), TokenError> {
    let header: Header = json_segment(segments.header)?;
    if header.crit.is_some() {
        return Err(TokenError::Malformed);
    }
    let alg = Algorithm::parse(&header.alg).ok_or(TokenError::Algorithm)?;
    let signature = decoded(segments.signature)?;
    let signed = segments.signed.as_bytes();
    keys.verify(alg, header.kid.as_deref(), signed, &signature)
        .map_err(|error| match error {
            SignatureError::UnknownKey => TokenError::UnknownKey,
            SignatureError::Invalid => TokenError::Signature,
        })
}

fn subject_of(claims: &Map<String, Value>) -> Option<&str> {
    let subject = claims.get("sub")?.as_str()?;
    (1..=MAX_SUBJECT_BYTES)
        .contains(&subject.len())
        .then_some(subject)
}

fn decoded(segment: &str) -> Result<Vec<u8>, TokenError> {
    URL_SAFE_NO_PAD
        .decode(segment)
        .map_err(|_| TokenError::Malformed)
}

fn json_segment<T: serde::de::DeserializeOwned>(segment: &str) -> Result<T, TokenError> {
    serde_json::from_slice(&decoded(segment)?).map_err(|_| TokenError::Malformed)
}

fn check_claims(claims: &Map<String, Value>, expected: &Expected) -> Result<(), TokenError> {
    if claims.get("iss").and_then(Value::as_str) != Some(expected.issuer) {
        return Err(TokenError::Issuer);
    }
    check_audience(claims, expected.client_id)?;
    check_dates(claims, expected.now)?;
    if claims.get("nonce").and_then(Value::as_str) != Some(expected.nonce) {
        return Err(TokenError::Nonce);
    }
    Ok(())
}

fn check_dates(claims: &Map<String, Value>, now: i64) -> Result<(), TokenError> {
    let date = |claim: &str| claims.get(claim).and_then(Value::as_i64);
    let expires = date("exp").ok_or(TokenError::Expired)?;
    if now >= expires.saturating_add(CLOCK_SKEW_SECS) {
        return Err(TokenError::Expired);
    }
    let latest_start = date("iat").max(date("nbf"));
    if latest_start.is_some_and(|at| at > now + CLOCK_SKEW_SECS) {
        return Err(TokenError::NotYetValid);
    }
    Ok(())
}

fn check_audience(claims: &Map<String, Value>, client_id: &str) -> Result<(), TokenError> {
    let audiences: Vec<&str> = match claims.get("aud") {
        Some(Value::String(one)) => vec![one.as_str()],
        Some(Value::Array(many)) => many.iter().filter_map(Value::as_str).collect(),
        _ => Vec::new(),
    };
    if !audiences.contains(&client_id) {
        return Err(TokenError::Audience);
    }
    let authorized = claims.get("azp").and_then(Value::as_str);
    let ours = match authorized {
        Some(azp) => azp == client_id,
        None => audiences.len() == 1,
    };
    if ours {
        Ok(())
    } else {
        Err(TokenError::Audience)
    }
}

#[cfg(test)]
mod tests;
