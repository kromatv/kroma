//! API surface: composes each feature module's `routes()` into the `/api`
//! router, then layers CORS, tracing and the SPA fallback. Individual routes
//! live next to their handlers in the submodules, not here.

pub mod admin;
pub mod card;
pub mod dto;
pub mod error;
pub mod playback;
pub mod poster;
pub mod ws;

mod accounts;
mod cast;
mod chapters;
mod diagnostics;
pub mod direct;
mod discover;
mod downloads_overlay;
mod etag;
mod extract;
mod handoff;
mod home;
pub mod host_events;
mod host_config;
mod host_identity;
mod host_jobs;
mod host_lan;
mod images;
mod inbound;
mod invites;
mod mail;
mod media;
pub mod media_ticket;
mod metadata;
mod modules;
mod monitoring;
mod notifications;
pub mod online_subs;
mod origin;
mod passkeys;
mod people;
mod permission;
mod pin;
mod plugin;
mod point;
mod presence;
mod profiling;
mod recommend;
mod releases;
mod chosen_art;
mod managed_title;
mod rematch;
mod remote_art;
mod reports;
mod requests;
mod router;
pub mod seam;
mod search;
mod sent;
mod server_status;
mod spa;
mod sso;
mod stream;
mod suggest;
mod themes;
mod title_edit_suggestions;
mod title_edits;
mod together;
mod trailers;
mod ui_actions;
mod util;
mod visibility;

#[cfg(test)]
mod it_accounts;
#[cfg(test)]
mod it_accounts_faults;
#[cfg(test)]
mod it_admin;
#[cfg(test)]
mod it_admin2;
#[cfg(test)]
mod it_admin_manage;
#[cfg(test)]
mod it_auth;
#[cfg(test)]
mod it_auth_faults;
#[cfg(test)]
mod it_backup;
#[cfg(test)]
mod it_backup_libraries;
#[cfg(test)]
mod it_backup_schedule;
#[cfg(test)]
mod it_cast;
#[cfg(test)]
mod it_content;
#[cfg(test)]
mod it_device_versions;
#[cfg(test)]
mod it_diagnostics;
#[cfg(test)]
mod it_direct;
#[cfg(test)]
mod it_direct_public;
#[cfg(test)]
mod it_direct_reach;
#[cfg(test)]
mod it_discover;
#[cfg(test)]
mod it_external_subtitles;
#[cfg(test)]
mod it_first_run;
#[cfg(test)]
mod it_handoff;
#[cfg(test)]
mod it_handoff_house;
#[cfg(test)]
mod it_host_identity;
#[cfg(test)]
mod it_host_settings;
#[cfg(test)]
mod it_images;
#[cfg(test)]
mod it_importer_calls;
#[cfg(test)]
mod it_importer_unlock;
#[cfg(test)]
mod it_importers;
#[cfg(test)]
mod it_imports;
#[cfg(test)]
mod it_imports_folders;
#[cfg(test)]
mod it_imports_people;
#[cfg(test)]
mod it_invitation_mail;
#[cfg(test)]
mod it_invites;
#[cfg(test)]
mod it_lan;
#[cfg(test)]
mod it_library_visibility;
#[cfg(test)]
mod it_chosen_art;
#[cfg(test)]
mod it_module_notification_art;
#[cfg(test)]
mod it_module_notification_links;
#[cfg(test)]
mod it_module_places;
#[cfg(test)]
mod it_title_edits;
#[cfg(test)]
mod it_title_edit_suggestions;
#[cfg(test)]
mod it_posters_beside;
#[cfg(test)]
mod it_settings_libraries;
#[cfg(test)]
mod it_mail_relay;
#[cfg(test)]
mod it_account_identifiers;
#[cfg(test)]
mod it_kids;
#[cfg(test)]
mod it_maturity;
#[cfg(test)]
mod it_chapters;
#[cfg(test)]
mod it_media;
#[cfg(test)]
mod it_module_config;
#[cfg(test)]
mod it_module_dev_entry;
#[cfg(test)]
mod it_module_events;
#[cfg(test)]
mod it_module_frontend;
#[cfg(test)]
mod it_module_native;
#[cfg(test)]
mod it_media_bearer;
#[cfg(test)]
mod it_media_ticket;
#[cfg(test)]
mod it_ticketed_origin;
#[cfg(test)]
mod it_home;
#[cfg(test)]
mod it_home_rows;
#[cfg(test)]
mod it_movie_cards;
#[cfg(test)]
mod it_movie_list_encoding;
#[cfg(test)]
mod it_member_reach;
#[cfg(test)]
mod it_monitoring;
#[cfg(test)]
mod it_network;
#[cfg(test)]
mod it_not_interested;
#[cfg(test)]
mod it_notification_buttons;
#[cfg(test)]
mod it_notification_images;
#[cfg(test)]
mod it_notification_inbox;
#[cfg(test)]
mod it_notification_types;
#[cfg(test)]
mod it_notifications;
#[cfg(test)]
mod it_online_subs;
#[cfg(test)]
mod it_passkeys;
#[cfg(test)]
mod it_people;
#[cfg(test)]
pub(crate) mod it_performance;
#[cfg(test)]
mod it_statement_budget;
#[cfg(test)]
mod it_pin;
#[cfg(test)]
mod it_pin_lockout;
#[cfg(test)]
mod it_playback;
#[cfg(test)]
mod it_playback_faults;
#[cfg(test)]
mod it_viewings;
#[cfg(test)]
mod it_presence;
#[cfg(test)]
mod it_push_seal;
#[cfg(test)]
mod it_licenses;
#[cfg(test)]
mod it_offline_downloads;
#[cfg(test)]
mod it_reactions;
#[cfg(test)]
mod it_releases;
#[cfg(test)]
mod it_rematch;
#[cfg(test)]
mod it_remote_art;
#[cfg(test)]
mod it_reports;
#[cfg(test)]
mod it_requests_calendar;
#[cfg(test)]
mod it_requests_ledger;
#[cfg(test)]
mod it_reset;
#[cfg(test)]
mod it_reset_faults;
#[cfg(test)]
mod it_saved_titles;
#[cfg(test)]
mod it_screens;
#[cfg(test)]
mod it_search;
#[cfg(test)]
mod it_server_restart;
#[cfg(test)]
mod it_server_status;
#[cfg(test)]
mod it_setup;
#[cfg(test)]
mod it_store_setup;
#[cfg(test)]
mod it_store_versions;
#[cfg(test)]
mod it_sso;
#[cfg(test)]
mod it_sso_account;
#[cfg(test)]
mod it_sso_admin;
#[cfg(test)]
mod it_stream_hls;
#[cfg(test)]
mod it_subtitle_generation;
#[cfg(test)]
mod it_suggest;
#[cfg(test)]
mod it_together;
#[cfg(test)]
mod it_trailers;
#[cfg(test)]
mod it_ui_actions;
#[cfg(test)]
mod it_updates;
#[cfg(test)]
mod it_verify_email;
#[cfg(test)]
mod it_waiting_account;
#[cfg(test)]
mod it_waiting_doors;
#[cfg(test)]
mod it_waiting_reset;
#[cfg(test)]
pub(crate) mod test_support;

pub use router::router;
