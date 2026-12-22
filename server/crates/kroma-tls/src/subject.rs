//! What a certificate is for: the address the internet reaches this server at,
//! or the name a relay leads to it by.

use std::fmt::Debug;
use std::net::IpAddr;

use anyhow::{Context, Result};
use instant_acme::Identifier;
use rcgen::SanType;
use serde::de::DeserializeOwned;
use serde::{Deserialize, Serialize};

const HOUR_MS: i64 = 3_600_000;
const DAY_MS: i64 = 24 * HOUR_MS;

/// Something an authority signs a certificate for, and for how long it does.
pub trait Subject:
    Clone + Debug + PartialEq + Serialize + DeserializeOwned + Send + Sync + 'static
{
    /// The kind of certificate asked for, the authority's usual one for `None`.
    const PROFILE: Option<&'static str>;
    const RENEW_AFTER_MS: i64;
    const LIFE_MS: i64;

    fn identifier(&self) -> Identifier;

    fn alternative_name(&self) -> Result<SanType>;
}

/// An authority signs for an address for 160 hours and no longer.
impl Subject for IpAddr {
    const PROFILE: Option<&'static str> = Some("shortlived");
    const RENEW_AFTER_MS: i64 = 72 * HOUR_MS;
    const LIFE_MS: i64 = 156 * HOUR_MS;

    fn identifier(&self) -> Identifier {
        Identifier::Ip(*self)
    }

    fn alternative_name(&self) -> Result<SanType> {
        Ok(SanType::IpAddress(*self))
    }
}

/// A name this server is reached by. Its certificate lives for 90 days, and is
/// renewed early enough for an authority that comes to sign for 45.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct HostName(pub String);

impl Subject for HostName {
    const PROFILE: Option<&'static str> = None;
    const RENEW_AFTER_MS: i64 = 30 * DAY_MS;
    const LIFE_MS: i64 = 89 * DAY_MS;

    fn identifier(&self) -> Identifier {
        Identifier::Dns(self.0.clone())
    }

    fn alternative_name(&self) -> Result<SanType> {
        let name = self.0.as_str().try_into();
        Ok(SanType::DnsName(name.context("this is no host name")?))
    }
}
