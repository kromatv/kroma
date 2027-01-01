//! Every change to the core schema since the baseline, oldest first. A step
//! that has shipped is never edited: a new change is a new step at the end.

use kroma_sqlite::{Run, Step};

// One name for the step and its file, so the two cannot drift apart and a step
// reads as the one line it is.
macro_rules! sql_step {
    ($name:literal) => {
        Step {
            name: $name,
            run: Run::Sql(include_str!(concat!("steps/", $name, ".sql"))),
            rebuilds: false,
        }
    };
}

/// The oldest version whose build still reads the latest one: the last step that
/// drops or rewrites what was there. `table_versions.rs` derives it.
pub(super) const READABLE_FROM: u32 = 61;

pub(super) const STEPS: &[Step] = &[
    sql_step!("0002_upgrade_tasks"),
    sql_step!("0003_notification_subjects"),
    sql_step!("0004_notification_dedupe"),
    sql_step!("0005_drop_item_probe_columns"),
    sql_step!("0006_notification_folding"),
    sql_step!("0007_notification_resolve"),
    sql_step!("0008_notification_deliveries"),
    sql_step!("0009_network_flows_daily"),
    sql_step!("0010_notification_types"),
    sql_step!("0011_network_inbound_daily"),
    sql_step!("0012_item_vectors_updated"),
    Step {
        name: "0013_stored_tokens",
        run: Run::Code(super::stored_tokens::hash_bearers),
        rebuilds: false,
    },
    sql_step!("0014_notification_engagement"),
    sql_step!("0015_sign_in_identities"),
    sql_step!("0016_device_app"),
    sql_step!("0017_device_address"),
    sql_step!("0018_suggestion_languages"),
    sql_step!("0019_downloads_protocol"),
    Step {
        name: "0020_waiting_accounts",
        run: Run::Code(super::waiting_accounts::rebuild_users),
        rebuilds: true,
    },
    sql_step!("0021_imports"),
    sql_step!("0022_import_folders"),
    sql_step!("0023_import_held_states"),
    sql_step!("0024_import_identities"),
    sql_step!("0025_cast_devices"),
    sql_step!("0026_absent_titles"),
    sql_step!("0027_setup"),
    sql_step!("0028_import_plays"),
    sql_step!("0029_profile_maturity"),
    sql_step!("0030_profile_title_rules"),
    sql_step!("0031_kids_profiles"),
    sql_step!("0032_watch_removals"),
    sql_step!("0033_external_subtitle_languages"),
    sql_step!("0034_art_beside"),
    sql_step!("0035_art_chosen"),
    sql_step!("0036_title_edits"),
    sql_step!("0037_text_beside"),
    sql_step!("0038_text_beside_tmdb"),
    sql_step!("0039_title_shown"),
    sql_step!("0040_nfo_before_tmdb"),
    sql_step!("0041_text_beside_premiered"),
    sql_step!("0042_text_beside_sorttitle"),
    sql_step!("0043_text_beside_elsewhere"),
    sql_step!("0044_text_beside_originaltitle"),
    sql_step!("0045_text_beside_tagline"),
    sql_step!("0046_text_beside_director"),
    sql_step!("0047_title_shown_directors"),
    sql_step!("0048_content_rating"),
    sql_step!("0049_title_cast"),
    sql_step!("0050_people_found"),
    sql_step!("0051_text_beside_studio"),
    sql_step!("0052_phrase_vectors"),
    sql_step!("0053_narrow_home_indexes"),
    sql_step!("0054_file_chapters"),
    sql_step!("0055_for_you_shown"),
    sql_step!("0056_not_interested"),
    sql_step!("0057_reactions"),
    sql_step!("0058_listed_notifications"),
    sql_step!("0059_text_beside_origin"),
    sql_step!("0060_art_embedded"),
    sql_step!("0061_text_beside_tags"),
    sql_step!("0062_tmdb_answers"),
    sql_step!("0063_notification_expiry"),
    sql_step!("0064_together_rooms"),
    sql_step!("0065_push_seal"),
    sql_step!("0066_small_downloads"),
    sql_step!("0067_learnt_ranking"),
    sql_step!("0068_rows_shown"),
    sql_step!("0069_titles_suggested"),
    sql_step!("0070_schema_history"),
    sql_step!("0071_seasons_beside"),
    sql_step!("0072_crew_written"),
    sql_step!("0073_time_format"),
    sql_step!("0074_file_songs"),
    sql_step!("0075_file_cast"),
];
