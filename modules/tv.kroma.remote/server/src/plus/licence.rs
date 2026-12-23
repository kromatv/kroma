use kroma::prelude::*;

/// How often a plan is paid.
#[derive(Debug, Default, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, kroma::Wire)]
#[serde(rename_all = "camelCase")]
pub enum Every {
    #[default]
    Year,
    Month,
}

/// Why a licence is carried slower than its plan.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, kroma::Wire)]
#[serde(rename_all = "camelCase")]
pub enum SlowedBy {
    Volume,
    Operator,
}

/// Whether the relay carries a licence, and at which speed.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, kroma::Wire)]
#[serde(rename_all = "camelCase")]
pub enum LicenceState {
    Active,
    Slowed,
    Blocked,
    Ended,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, kroma::Wire)]
#[serde(rename_all = "camelCase")]
pub struct Standing {
    pub state: LicenceState,
    /// Bits a second, none when the relay does not limit it.
    pub bps: Option<u64>,
    pub why: Option<SlowedBy>,
    /// What the operator wrote for this server's administrator.
    pub reason: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, kroma::Wire)]
#[serde(rename_all = "camelCase")]
pub struct Traffic {
    pub used: u64,
    pub included: Option<u64>,
    pub resets_at: i64,
}

/// A place in the world with relays.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, kroma::Wire)]
pub struct Place {
    pub id: String,
    /// ISO 3166, for the shell to name in the reader's language.
    pub country: String,
    /// Tells two places in one country apart.
    pub city: Option<String>,
}

/// Where this server's relays are, and where its owner may have them.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, kroma::Wire)]
pub struct Whereabouts {
    /// The place the owner chose, none for the one that serves this server best.
    pub chosen: Option<String>,
    pub at: Option<String>,
    pub open: Vec<Place>,
}

/// The licence this server holds, as the licence service describes it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, kroma::Wire)]
#[serde(rename_all = "camelCase")]
pub struct Licence {
    pub plan: String,
    /// What the server is reached by under the relays' domain, once its owner chose it.
    #[serde(default)]
    pub name: Option<String>,
    #[serde(default)]
    pub place: Option<Whereabouts>,
    pub standing: Standing,
    pub traffic: Traffic,
    pub paid_until: Option<i64>,
    pub ends_at: Option<i64>,
    pub renews: bool,
    /// Whether the page where its buyer manages it can be asked for.
    pub is_managed: bool,
}

impl Licence {
    pub(crate) fn is_running(&self) -> bool {
        self.standing.state != LicenceState::Ended
    }

    pub(crate) fn is_unpaid(&self, now: i64) -> bool {
        self.is_running() && self.paid_until.is_some_and(|until| until < now)
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, kroma::Wire)]
pub struct Price {
    /// In hundredths, the same in each of `currencies`.
    pub amount: u32,
    /// Whoever pays in another one pays the first of them converted.
    pub currencies: Vec<String>,
}

/// A plan on sale.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, kroma::Wire)]
#[serde(rename_all = "camelCase")]
pub struct Plan {
    pub id: String,
    pub monthly_bytes: u64,
    pub bps: u64,
    pub yearly: Price,
    /// None for a plan that is only paid by the year.
    #[serde(default)]
    pub monthly: Option<Price>,
    /// Whether anybody can buy it now.
    #[serde(default = "available")]
    pub is_available: bool,
}

fn available() -> bool {
    true
}

/// The plans on sale, and the countries a buyer may live in, none for any of them.
#[derive(Debug, Default, Clone, PartialEq, Eq, Serialize, Deserialize, kroma::Wire)]
#[serde(rename_all = "camelCase")]
pub struct PriceList {
    pub plans: Vec<Plan>,
    #[serde(default)]
    pub sold_in: Vec<String>,
}
