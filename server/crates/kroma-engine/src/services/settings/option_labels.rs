//! What a select's options read as in the reader's language, beside the values
//! they store.

use crate::i18n;

use super::schema::{SettingGroup, SettingRow};
use super::EmailDelivery;

pub(super) type Choice = (&'static str, &'static str);

pub(super) const INTRO_DETECTION: [Choice; 3] = [
    ("off", "admin.introDetectionOff"),
    ("chapters", "admin.introDetectionChapters"),
    ("fingerprint", "admin.introDetectionFingerprint"),
];

impl SettingRow {
    pub(super) fn with_choices(self, choices: &[Choice], t: impl Fn(&str) -> String) -> Self {
        Self {
            options: choices
                .iter()
                .map(|(value, _)| (*value).to_owned())
                .collect(),
            option_labels: Some(choices.iter().map(|(_, key)| t(key)).collect()),
            ..self
        }
    }

    pub(super) fn naming(self, option: &str, label: &str) -> Self {
        let labels = self
            .options
            .iter()
            .map(|value| if value == option { label } else { value })
            .map(str::to_owned)
            .collect();
        Self {
            option_labels: Some(labels),
            ..self
        }
    }
}

/// `groups` with each select whose stored values are words or sentinels named
/// in the reader's language.
pub(super) fn name_options(groups: Vec<SettingGroup>, locale: &str) -> Vec<SettingGroup> {
    let t = |key: &str| i18n::t(locale, key, &[]);
    groups
        .into_iter()
        .map(|group| SettingGroup {
            rows: group
                .rows
                .into_iter()
                .map(|row| name_row(row, &t))
                .collect(),
            ..group
        })
        .collect()
}

fn name_row(row: SettingRow, t: &impl Fn(&str) -> String) -> SettingRow {
    match row.key.as_str() {
        "introDetection" => row.with_choices(&INTRO_DETECTION, t),
        "emailDelivery" => row.with_choices(&EmailDelivery::CHOICES, t),
        "mediaConcurrency" => row.naming("0", &t("admin.optionAuto")),
        "acqMovieLibrary" | "acqSeriesLibrary" => row.naming("Auto", &t("admin.optionAuto")),
        "acqStallHours" | "acqRssMinutes" => row.naming("0", &t("admin.optionNever")),
        _ => row,
    }
}

pub(super) fn percents(locale: &str, values: &[&str]) -> Vec<String> {
    values
        .iter()
        .map(|value| i18n::t(locale, "admin.optionPercent", &[("value", value)]))
        .collect()
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    fn select(options: &[&str]) -> SettingRow {
        SettingRow {
            key: "k".to_owned(),
            label: "Label".to_owned(),
            desc: None,
            kind: "select",
            options: options.iter().map(|o| (*o).to_owned()).collect(),
            option_labels: None,
            value: json!(""),
            applied: true,
            configured: None,
            names: None,
        }
    }

    #[test]
    fn choices_set_the_stored_values_and_name_each_in_the_readers_language() {
        let row = select(&[]);

        let labelled = row.with_choices(&INTRO_DETECTION, |key| i18n::t("fr", key, &[]));

        assert_eq!(labelled.options, ["off", "chapters", "fingerprint"]);
        assert_eq!(
            labelled.option_labels.unwrap(),
            ["Désactivée", "Chapitres", "Empreinte"]
        );
    }

    #[test]
    fn naming_one_option_leaves_the_others_as_they_are_stored() {
        let row = select(&["0", "15", "30"]);

        let labelled = row.naming("0", "Never");

        assert_eq!(labelled.option_labels.unwrap(), ["Never", "15", "30"]);
    }

    #[test]
    fn a_percentage_follows_the_typography_of_each_language() {
        let values = ["5", "90"];

        let english = percents("en", &values);
        let french = percents("fr", &values);

        assert_eq!(english, ["5%", "90%"]);
        assert_eq!(french, ["5\u{a0}%", "90\u{a0}%"]);
    }

    #[test]
    fn the_wire_names_the_labels_beside_the_options_and_only_when_there_are_some() {
        let plain = serde_json::to_value(select(&["a"])).unwrap();
        let labelled = serde_json::to_value(select(&["a"]).naming("a", "A")).unwrap();

        assert!(plain.get("optionLabels").is_none());
        assert_eq!(labelled["optionLabels"], json!(["A"]));
    }
}
