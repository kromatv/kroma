//! Typed response DTOs for endpoints whose JSON was previously assembled ad-hoc
//! with `serde_json::json!`: a single source of truth the TS clients mirror via
//! zod (`packages/core`). `#[serde(rename_all = "camelCase")]` maps snake_case
//! Rust fields to the camelCase clients expect.

mod admin;
mod auth;
mod flags;
mod pairing;
mod search;
mod sso;

pub use admin::{
    AdminLibrary, AdminOverview, AdminUsers, CacheInfo, Health, HistoryBucket, HistoryStats,
    LlmAdminConfig, LlmProviderView, NotificationImage, NotificationImages, ServerInfo,
    ServerTime, SettingsView, StorageInfo,
};
pub use auth::{
    AuthConfig, AuthResult, InviteCheck, InviteCreated, PasskeyInfo, ResetCheck, ResetCreated,
    SessionInfo, SessionResult, SessionUser, VerificationCreated,
};
pub use flags::{FlagView, FlagsView};
pub use pairing::{PairingPoll, QuickConnectInit};
pub use sso::{
    BrandView, Discovered, FlowResult, FlowStarted, GateMethod, IdentityView, JoinRequestView,
    JoinRequests, LookView, MethodView, PresetView, ProviderView, SignInAdmin, SignInMethods,
    TestReportView,
};
pub use search::{
    one_per_title, PersonDetailResponse, PersonHit, PersonResponse, SearchHit, SearchResponse,
};
