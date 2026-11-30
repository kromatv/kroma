use serde::Deserialize;

#[derive(Debug, Default, Deserialize)]
#[serde(default)]
pub(crate) struct ConnectAsk {
    pub pending: Option<String>,
}

#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub(crate) struct SurveyAsk {
    pub sign_in: String,
    pub server: String,
}

#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub(crate) struct TitlesAsk {
    pub sign_in: String,
    pub server: String,
    pub library: String,
    pub cursor: Option<String>,
    pub limit: Option<u64>,
}

#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub(crate) struct StatesAsk {
    pub sign_in: String,
    pub server: String,
    pub user: String,
    pub library: String,
    pub cursor: Option<String>,
    pub changed_since: Option<i64>,
    pub limit: Option<u64>,
}

#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub(crate) struct PlaysAsk {
    pub sign_in: String,
    pub server: String,
    pub cursor: Option<String>,
    pub changed_since: Option<i64>,
    pub limit: Option<u64>,
}

#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub(crate) struct ForgetAsk {
    pub sign_in: String,
}

/// It carries the PIN the owner typed, so it has no `Debug`.
#[derive(Default, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub(crate) struct UnlockAsk {
    pub sign_in: String,
    pub server: String,
    pub user: String,
    pub pin: String,
}

#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub(crate) struct DiscoverAsk {
    pub(crate) wait_ms: Option<u32>,
}
