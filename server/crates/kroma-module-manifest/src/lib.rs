//! The KROMA server module contract: a module describes itself and declares
//! what it needs and answers. [`ModuleManifest`]/[`Contribution`] is the wire
//! shape the frontend `@kromatv/module-sdk` mirrors.

mod about;
mod compat;
mod config_setting;
mod consent;
mod event;
mod helpers;
mod interface;
mod manifest;
mod matching;
mod news;
mod notifications;
mod permissions;
mod settings_scope;
mod ui;
mod widening;

pub use about::About;
pub use compat::{
    engines_satisfied, fallbacks_newest_first, interface_satisfied, is_newer, range_matches,
    version_satisfies, EngineRefusal, KNOWN_ENGINES,
};
pub use config_setting::ConfigSetting;
pub use event::ModuleEvent;
pub use interface::{interface_compatible, HOST_INTERFACE};
pub use kroma_module_wire::NotificationType;
pub use manifest::MODULE_SCHEMA_VERSION;
pub use manifest::{
    ComponentNeeds, ConfigField, Contribution, CoreScope, Dependency, FeRemote, Helper, HelperAsset, ModuleManifest, PointDef, PointReq,
    Storage, Version,
};
pub use matching::{host_matches, purpose_covers};
pub use news::{read_news, News};
pub use permissions::{
    Attempt, Connect, Discovery, FsPermissions, FsRoot, Listen, MediaTool, NetPermissions, Permissions, Proto,
    Reach,
};
pub use settings_scope::SettingsScope;
pub use ui::{read_ui, Ui, UiAction, UiEntry, UiWhen, ACTION_SLOTS};
pub use widening::Declared;

mod core_schema;

pub use compat::Provides;
pub use core_schema::{CoreSchema, TableVersions};

mod words;

pub use words::{Translations, Words};
