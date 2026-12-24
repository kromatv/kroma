//! The admin settings-view schema: the grouped, localised rows the console
//! renders, with each row's current value overlaid from the store.

use serde::Serialize;
use serde_json::Value;

use super::option_names::OptionNames;
use super::store::Settings;
use crate::config::Config;

mod page;
mod views;

pub(super) use page::{Choice, Page};

#[derive(Debug, Clone, Serialize)]
pub struct SettingRow {
    pub key: String,
    pub label: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub desc: Option<String>,
    pub kind: &'static str,
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub options: Vec<String>,
    #[serde(rename = "optionLabels", skip_serializing_if = "Option::is_none")]
    pub option_labels: Option<Vec<String>>,
    pub value: Value,
    pub applied: bool,
    // `password` rows only: whether a value is stored. The value itself never
    // leaves the server.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub configured: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub names: Option<OptionNames>,
}

#[derive(Debug, Clone, Serialize)]
pub struct SettingGroup {
    pub title: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub desc: Option<String>,
    pub rows: Vec<SettingRow>,
}

/// The grouped schema for one admin settings view; an unknown view yields no
/// groups. Only a setting the server enforces is offered.
pub fn groups(view: &str, settings: &Settings, config: &Config, locale: &str) -> Vec<SettingGroup> {
    let page = Page { settings, locale };
    match view {
        "general" => views::general(&page),
        "network" => views::network(&page, config),
        "transcoder" => views::transcoder(&page, config),
        "acquisition" => views::acquisition(&page, config),
        "vpn" => views::vpn(&page),
        _ => Vec::new(),
    }
}

#[cfg(test)]
mod tests;
