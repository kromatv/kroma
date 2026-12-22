//! The signed certificate this server last got, on disk between two starts.

use std::net::IpAddr;
use std::path::Path;

use anyhow::{Context, Result};
use serde::{Deserialize, Serialize};

use crate::authority::Signed;
use crate::private;

const FILE: &str = "public.json";

/// A signed certificate, the address it is for, and when it was signed.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct Kept {
    pub(crate) ip: IpAddr,
    pub(crate) signed_at_ms: i64,
    pub(crate) chain: String,
    pub(crate) key: String,
}

impl Kept {
    pub(crate) fn new(ip: IpAddr, signed_at_ms: i64, signed: Signed) -> Self {
        Self {
            ip,
            signed_at_ms,
            chain: signed.chain,
            key: signed.key,
        }
    }

    pub(crate) fn read(folder: &Path) -> Option<Self> {
        let kept = std::fs::read(folder.join(FILE)).ok()?;
        serde_json::from_slice(&kept).ok()
    }

    pub(crate) fn write(&self, folder: &Path) -> Result<()> {
        private::write(&folder.join(FILE), &serde_json::to_vec(self)?)
            .context("the certificate could not be kept")
    }
}
