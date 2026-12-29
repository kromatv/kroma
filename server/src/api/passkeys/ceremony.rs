use std::collections::HashMap;
use std::sync::{LazyLock, Mutex, MutexGuard, PoisonError};

use axum::http::{HeaderMap, StatusCode};
use axum::response::Response;
use webauthn_rs::prelude::{
    CreationChallengeResponse, DiscoverableAuthentication, Passkey, PasskeyRegistration, Url, Uuid,
    Webauthn, WebauthnBuilder,
};
use webauthn_rs_proto::ResidentKeyRequirement;

use crate::api::error::lerr;
use crate::services::auth;
use crate::services::jobs::now_secs;
use crate::state::SharedState;

const CEREMONY_TTL_SECS: i64 = 300;
// A ceiling on live ceremonies, so an anonymous flood of authenticate/start
// cannot grow the map without bound. Far above any real concurrent login count.
const MAX_CEREMONIES: usize = 4096;

pub(super) enum Ceremony {
    Register {
        user_id: String,
        reg: PasskeyRegistration,
    },
    Discover {
        auth: DiscoverableAuthentication,
    },
}

struct Entry {
    expires: i64,
    ceremony: Ceremony,
}

impl Entry {
    fn lives_at(&self, now: i64) -> bool {
        self.expires > now
    }
}

static CEREMONIES: LazyLock<Mutex<HashMap<String, Entry>>> =
    LazyLock::new(|| Mutex::new(HashMap::new()));

fn ceremonies() -> MutexGuard<'static, HashMap<String, Entry>> {
    CEREMONIES.lock().unwrap_or_else(PoisonError::into_inner)
}

pub(super) fn stash(ceremony: Ceremony) -> String {
    keep(&mut ceremonies(), ceremony)
}

fn keep(live: &mut HashMap<String, Entry>, ceremony: Ceremony) -> String {
    let id = auth::random_token();
    let now = now_secs();
    live.retain(|_, entry| entry.lives_at(now));
    while live.len() >= MAX_CEREMONIES {
        shed_the_oldest(live);
    }
    let expires = now + CEREMONY_TTL_SECS;
    live.insert(id.clone(), Entry { expires, ceremony });
    id
}

// A started ceremony nobody finishes is worthless, so shedding the oldest costs
// a flood its slots before it costs a real login its own.
fn shed_the_oldest(live: &mut HashMap<String, Entry>) {
    let oldest = live.iter().min_by_key(|(_, entry)| entry.expires);
    let oldest = oldest.map(|(id, _)| id.clone());
    oldest.and_then(|id| live.remove(&id));
}

pub(super) fn take(id: &str) -> Option<Ceremony> {
    let entry = ceremonies().remove(id)?;
    entry.lives_at(now_secs()).then_some(entry.ceremony)
}

// Deterministic, so re-registration keeps the same WebAuthn user handle.
pub(super) fn user_uuid(user_id: &str) -> Uuid {
    Uuid::new_v5(&Uuid::NAMESPACE_OID, user_id.as_bytes())
}

/// The origins a passkey assertion is accepted from. When the operator has set a
/// canonical web URL (or a Remote Access URL), those are the only origins
/// honoured, which stops another service sharing the host name on a different
/// port from relaying an assertion for this server. Empty when neither is set:
/// a fresh install then trusts the request origin, so passkeys work out of the
/// box and a LAN-only server is not locked out.
pub(crate) fn allowed_origins(state: &SharedState) -> Vec<String> {
    let remote = crate::services::settings::public_url(&state.settings);
    let mut origins: Vec<String> = state
        .config
        .web_url
        .iter()
        .chain([&remote])
        .map(|url| url.trim().trim_end_matches('/').to_string())
        .filter(|origin| !origin.is_empty())
        .collect();
    origins.dedup();
    origins
}

pub(super) fn refused(loc: &str, code: &'static str) -> Response {
    lerr(loc, StatusCode::BAD_REQUEST, code)
}

pub(super) fn relying_party(
    headers: &HeaderMap,
    loc: &str,
    allowed: &[String],
) -> Result<Webauthn, Response> {
    let origin = headers
        .get(axum::http::header::ORIGIN)
        .and_then(|v| v.to_str().ok())
        .ok_or_else(|| refused(loc, "passkey.originMissing"))?;
    relying_party_at(origin, allowed).ok_or_else(|| refused(loc, "passkey.originInvalid"))
}

// When the operator has pinned the origins, an assertion from anywhere else is
// refused before it is ever built into a ceremony. `allow_any_port` is kept only
// when nothing is pinned: a pinned origin carries its own port, and matching it
// exactly is the point.
fn relying_party_at(origin: &str, allowed: &[String]) -> Option<Webauthn> {
    let seen = origin.trim().trim_end_matches('/');
    let any_port = allowed.is_empty();
    if !any_port && !allowed.iter().any(|pinned| pinned == seen) {
        return None;
    }
    let url = Url::parse(origin).ok()?;
    let party = WebauthnBuilder::new(url.host_str()?, &url).ok()?;
    party.allow_any_port(any_port).rp_name("KROMA").build().ok()
}

pub(super) fn require_discoverable(ccr: &mut CreationChallengeResponse) {
    let selection = &mut ccr.public_key.authenticator_selection;
    let selection = selection.get_or_insert_default();
    selection.resident_key = Some(ResidentKeyRequirement::Required);
    selection.require_resident_key = true;
}

pub(super) fn parse_passkeys(blobs: &[String]) -> Vec<(String, Passkey)> {
    blobs
        .iter()
        .filter_map(|j| serde_json::from_str::<Passkey>(j).ok())
        .map(|pk| (hex::encode(pk.cred_id()), pk))
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sign_in_started() -> Ceremony {
        let origin = headers_with_origin("https://example.com");
        let webauthn = relying_party(&origin, "en", &[]).unwrap();
        let (_, auth) = webauthn.start_discoverable_authentication().unwrap();
        Ceremony::Discover { auth }
    }

    #[test]
    fn a_ceremony_is_over_the_second_it_expires() {
        let entry = Entry {
            expires: 10,
            ceremony: sign_in_started(),
        };

        assert!(entry.lives_at(9));
        assert!(!entry.lives_at(10));
    }

    #[test]
    fn past_the_ceiling_the_ceremony_that_would_expire_first_makes_room() {
        let mut live = HashMap::new();
        let first = keep(&mut live, sign_in_started());
        live.get_mut(&first).unwrap().expires -= 1;
        for _ in 1..MAX_CEREMONIES {
            keep(&mut live, sign_in_started());
        }
        let full = (live.len(), live.contains_key(&first));

        let last = keep(&mut live, sign_in_started());

        assert_eq!(full, (MAX_CEREMONIES, true));
        assert_eq!(live.len(), MAX_CEREMONIES);
        assert!(!live.contains_key(&first) && live.contains_key(&last));
    }

    #[test]
    fn a_new_ceremony_sweeps_out_those_that_are_over() {
        let mut live = HashMap::new();
        let over = keep(&mut live, sign_in_started());
        live.get_mut(&over).unwrap().expires = 0;

        let fresh = keep(&mut live, sign_in_started());

        assert_eq!(live.into_keys().collect::<Vec<_>>(), [fresh]);
    }

    fn headers_with_origin(origin: &str) -> HeaderMap {
        let mut h = HeaderMap::new();
        h.insert(
            axum::http::header::ORIGIN,
            axum::http::HeaderValue::from_str(origin).unwrap(),
        );
        h
    }

    #[test]
    fn a_pinned_origin_is_the_only_one_accepted() {
        let allowed = vec!["https://kroma.example".to_string()];

        assert!(relying_party(&headers_with_origin("https://kroma.example"), "en", &allowed).is_ok());
        assert!(relying_party(&headers_with_origin("https://kroma.example:8443"), "en", &allowed).is_err());
        assert!(relying_party(&headers_with_origin("https://evil.example"), "en", &allowed).is_err());
    }

    #[test]
    fn an_origin_no_passkey_can_be_bound_to_is_refused() {
        for origin in ["not an address", "data:text/plain,hello", "http://192.168.1.20:4040"] {
            assert!(relying_party(&headers_with_origin(origin), "en", &[]).is_err(), "{origin}");
        }
        assert!(relying_party(&HeaderMap::new(), "en", &[]).is_err());
    }

    #[test]
    fn with_nothing_pinned_the_request_origin_is_trusted() {
        assert!(relying_party(&headers_with_origin("https://kroma.local:4040"), "en", &[]).is_ok());
    }
}
