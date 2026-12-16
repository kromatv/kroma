//! The video encoder an operator chose for re-encodes.

use serde_json::json;

use crate::i18n;

use super::{SettingRow, Settings};

/// The setting that names the chosen encoder by its label.
pub const ENCODER_KEY: &str = "hwDevice";

const AUTO: &str = "Auto";
const SOFTWARE: &str = "software";

const BRANDS: [(&str, &str); 5] = [
    ("videotoolbox", "VideoToolbox"),
    ("qsv", "Quick Sync"),
    ("vaapi", "VA-API"),
    ("nvenc", "NVENC"),
    ("v4l2m2m", "V4L2"),
];

/// Hands the stored choice to the HLS engine, which uses it from the next
/// session on.
pub fn apply_encoder_choice(settings: &Settings) {
    kroma_media::hls::choose_encoder(&settings.get_str(ENCODER_KEY, AUTO));
}

pub(super) fn row(settings: &Settings, locale: &str) -> SettingRow {
    let t = |key: &str| i18n::t(locale, key, &[]);
    let options = options(&kroma_media::hls::usable_encoders());
    SettingRow {
        key: ENCODER_KEY.to_owned(),
        label: t("admin.videoEncoder"),
        desc: Some(t("admin.videoEncoderHint")),
        kind: "select",
        option_labels: Some(options.iter().map(|option| label(option, t)).collect()),
        options,
        value: json!(settings.get_str(ENCODER_KEY, AUTO)),
        applied: !kroma_media::hls::encoder_pinned_by_env(),
        configured: None,
        names: None,
    }
}

fn options(usable: &[&str]) -> Vec<String> {
    std::iter::once(AUTO)
        .chain(usable.iter().copied())
        .chain(std::iter::once(SOFTWARE))
        .map(str::to_owned)
        .collect()
}

fn label(option: &str, t: impl Fn(&str) -> String) -> String {
    match option {
        AUTO => t("admin.optionAuto"),
        SOFTWARE => t("admin.videoEncoderSoftware"),
        device => BRANDS
            .iter()
            .find(|(id, _)| *id == device)
            .map_or(device, |(_, brand)| brand)
            .to_owned(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_select_offers_the_probes_choice_then_each_usable_encoder_then_the_cpu() {
        assert_eq!(options(&["qsv", "vaapi"]), ["Auto", "qsv", "vaapi", "software"]);
    }

    #[test]
    fn a_host_with_no_usable_encoder_still_offers_the_probe_and_the_cpu() {
        assert_eq!(options(&[]), ["Auto", "software"]);
    }

    #[test]
    fn each_encoder_reads_as_its_makers_name_and_the_cpu_in_the_readers_language() {
        let t = |key: &str| i18n::t("fr", key, &[]);

        let labels: Vec<String> = options(&["videotoolbox", "qsv", "vaapi", "nvenc", "v4l2m2m"])
            .iter()
            .map(|option| label(option, t))
            .collect();

        assert_eq!(
            labels,
            [
                "Automatique",
                "VideoToolbox",
                "Quick Sync",
                "VA-API",
                "NVENC",
                "V4L2",
                "Logiciel (processeur)",
            ]
        );
    }

    #[test]
    fn an_encoder_the_console_has_no_name_for_reads_as_its_id() {
        let t = |key: &str| i18n::t("en", key, &[]);

        assert_eq!(label("amf", t), "amf");
    }

    #[test]
    fn the_row_names_every_option_it_offers() {
        let pool = crate::db::testing::temp_pool("settings-encoder");
        let settings = Settings::load(&pool);

        let row = row(&settings, "en");

        assert_eq!(
            row.option_labels.map(|labels| labels.len()),
            Some(row.options.len())
        );
    }
}
