//! The slice of the running app a module reaches through, and the blanket impl
//! that lifts it to the `Arc` a router carries as its state.

use std::any::{Any, TypeId};
use std::path::Path;
use std::sync::Arc;

use axum::http::StatusCode;
use axum::response::Response;

use kroma_module_wire::{
    Audience, EpisodeInfo, LanFailure, MatchCandidate, NotificationEvent, NotificationSettle,
    NotificationSpec, NotificationSubject, Permission, PinnedAnswer, PinnedRequest, User,
};

use super::{Contribution, Event, LibraryFolders};
use crate::config::ConfigError;

/// The slice of the running app a module's backend can reach. The binary's
/// `AppState` (as `Arc<AppState>` = `SharedState`) implements it; a module crate
/// names only this trait, never the app, so it stays a leaf and breaks the cycle.
pub trait HostCtx: Send + Sync + 'static {
    fn data_dir(&self) -> &Path;

    // Resolve a session bearer token to the account holding it, or `None` for a
    // missing, expired or unknown one. Blocking: in-process this is one indexed
    // read, out-of-process it is the `/_host/session` callback.
    fn session_user(&self, token: &str) -> Option<User>;

    // A failure is a localized `403` response.
    fn require(&self, user: &User, perm: Permission) -> Result<(), Response>;

    // Gate on holding ANY management capability (unlocks the console shell).
    fn require_any_admin(&self, user: &User) -> Result<(), Response>;

    // A localized JSON error for `user`'s account locale, from a message `key`.
    fn lerr(&self, user: &User, status: StatusCode, key: &str) -> Response;

    /// This module's own settings, one entry per setting its manifest declares
    /// under `config`, as [`config::read`](crate::config::read) answers them.
    fn module_settings(&self) -> Result<serde_json::Value, ConfigError> {
        crate::config::read()
    }

    fn setting_str(&self, key: &str, default: &str) -> String;
    fn setting_bool(&self, key: &str, default: bool) -> bool;
    fn setting_i64(&self, key: &str, default: i64) -> i64;
    // Persist a batch of settings atomically (one write).
    fn set_settings(&self, patch: std::collections::BTreeMap<String, serde_json::Value>);

    fn publish(&self, event: Event);
    // Publish an event addressed to ONE user. Required rather than defaulted: a
    // host that forgot it would silently swallow every addressed event.
    fn publish_to(&self, user_id: &str, event: Event);
    /// Whether `topic` is one of the host's own event types, which a module may
    /// not publish because clients act on it as the host's word.
    fn reserves_topic(&self, _topic: &str) -> bool {
        false
    }

    // Reaches the recipients' notification centre and the devices they subscribed. Answers how
    // many accounts were told. A module brings its own words with `NotificationSpec::custom`.
    fn notify(&self, audience: &Audience, spec: &NotificationSpec) -> usize;
    // Say that a subject no longer needs anyone: every row about it raised by
    // `event` loses its actions and names who settled it, for every holder or
    // for the one `settle.user` names. Returns how many rows moved.
    fn settle_notifications(&self, settle: &NotificationSettle) -> usize;
    // `settle_notifications` for every holder.
    fn resolve_notifications(
        &self,
        subject: &NotificationSubject,
        event: NotificationEvent,
        by: Option<&str>,
    ) -> usize {
        self.settle_notifications(&NotificationSettle::every(subject.clone(), event, by))
    }
    // Trigger a background job by its key (e.g. `"acquisition.import"`). No-op if
    // the key is unknown or already running.
    fn trigger_job(&self, key: &'static str, reason: &'static str);

    fn module_enabled(&self, id: &str) -> bool;

    // Resolved core-side from the persisted `libraries` setting, falling back to
    // the env-configured media dirs on first run. Empty when none configured.
    fn library_folders(&self) -> Vec<LibraryFolders>;
    /// Whether a module that must never go direct can leave right now.
    fn network_seal(&self) -> kroma_module_wire::NetworkSeal {
        kroma_module_wire::NetworkSeal::None
    }

    /// The device ids of the signed-in televisions that make a request on
    /// their own network for a module that declares `net.throughTelevision`.
    fn lan_televisions(&self) -> Vec<String> {
        Vec::new()
    }

    /// The device ids of the televisions listening that `account` signs in:
    /// the ones a module may ask on that account's behalf.
    fn lan_televisions_of(&self, _account: &str) -> Vec<String> {
        Vec::new()
    }

    /// Has the television `device` make `request` on its own network, and
    /// waits for what the device answered.
    fn lan_request(
        &self,
        _device: &str,
        _request: &PinnedRequest,
    ) -> Result<PinnedAnswer, LanFailure> {
        Err(LanFailure::Absent)
    }

    /// The Ed25519 public key this server is known by to KROMA+, in base64url.
    /// Only a module that declares a write of the setting `remoteRelay` is
    /// told; `None` for any other, and on a server too old to have one.
    fn server_key(&self) -> Option<String> {
        None
    }

    /// The server's signature on `payload`, a request to the licence service of
    /// KROMA+, in base64url. It is worth nothing anywhere else. Answered as
    /// [`server_key`](Self::server_key) is.
    fn sign_for_plus(&self, _payload: &str) -> Option<String> {
        None
    }

    // A credential the operator configured, by name (`"tmdb"`); `None` when it is not set up. By
    // name, so the contract does not grow with each provider.
    fn secret(&self, name: &str) -> Option<String>;

    // The metadata language tag (e.g. `"fr-FR"`) for TMDB lookups.
    fn metadata_language(&self) -> String;

    // The provider's titles for `query`, best first, by the scoring the automatic path uses.
    // `kind` is `movie` or `show`. Empty with no provider.
    fn metadata_candidates(&self, query: &str, kind: &str, year: Option<u32>)
        -> Vec<MatchCandidate>;

    // One season's episodes, as the provider names them. Best-effort: an empty
    // list is "nothing to add", never an error.
    fn metadata_episodes(&self, tmdb_id: u64, season: u32) -> Vec<EpisodeInfo>;

    // Prefer the typed [`service`] helper.
    fn get_service(&self, type_id: TypeId) -> Option<Arc<dyn Any + Send + Sync>>;

    /// Every installed, enabled, running module contributing `point`. This is the
    /// ONE hook the core offers for cross-module calls, and the reason it can
    /// route between modules whose purpose it cannot name: `point` is a contract
    /// name, never a module id, and the answer is a list because more than one
    /// module may answer the same point.
    ///
    /// Resolved per call rather than cached, so a provider that was just
    /// installed, restarted, or moved to another localhost port is picked up with
    /// nothing re-wired.
    fn contributions(&self, point: &str) -> Vec<Contribution>;
}

// The router state is `Arc<AppState>`, but the orphan rule forbids
// `impl HostCtx for Arc<AppState>` in the app crate. This blanket impl - legal
// here because the trait is local - lifts any `T: HostCtx` to `Arc<T>`.
impl<T: HostCtx + ?Sized> HostCtx for std::sync::Arc<T> {
    fn data_dir(&self) -> &Path {
        (**self).data_dir()
    }
    fn session_user(&self, token: &str) -> Option<User> {
        (**self).session_user(token)
    }
    fn require(&self, user: &User, perm: Permission) -> Result<(), Response> {
        (**self).require(user, perm)
    }
    fn require_any_admin(&self, user: &User) -> Result<(), Response> {
        (**self).require_any_admin(user)
    }
    fn lerr(&self, user: &User, status: StatusCode, key: &str) -> Response {
        (**self).lerr(user, status, key)
    }
    fn module_settings(&self) -> Result<serde_json::Value, ConfigError> {
        (**self).module_settings()
    }
    fn setting_str(&self, key: &str, default: &str) -> String {
        (**self).setting_str(key, default)
    }
    fn setting_bool(&self, key: &str, default: bool) -> bool {
        (**self).setting_bool(key, default)
    }
    fn setting_i64(&self, key: &str, default: i64) -> i64 {
        (**self).setting_i64(key, default)
    }
    fn set_settings(&self, patch: std::collections::BTreeMap<String, serde_json::Value>) {
        (**self).set_settings(patch)
    }
    fn publish(&self, event: Event) {
        (**self).publish(event)
    }
    fn publish_to(&self, user_id: &str, event: Event) {
        (**self).publish_to(user_id, event)
    }
    fn reserves_topic(&self, topic: &str) -> bool {
        (**self).reserves_topic(topic)
    }
    fn notify(&self, audience: &Audience, spec: &NotificationSpec) -> usize {
        (**self).notify(audience, spec)
    }
    fn settle_notifications(&self, settle: &NotificationSettle) -> usize {
        (**self).settle_notifications(settle)
    }
    fn trigger_job(&self, key: &'static str, reason: &'static str) {
        (**self).trigger_job(key, reason)
    }
    fn module_enabled(&self, id: &str) -> bool {
        (**self).module_enabled(id)
    }
    fn library_folders(&self) -> Vec<LibraryFolders> {
        (**self).library_folders()
    }
    fn network_seal(&self) -> kroma_module_wire::NetworkSeal {
        (**self).network_seal()
    }
    fn lan_televisions(&self) -> Vec<String> {
        (**self).lan_televisions()
    }
    fn lan_televisions_of(&self, account: &str) -> Vec<String> {
        (**self).lan_televisions_of(account)
    }
    fn lan_request(
        &self,
        device: &str,
        request: &PinnedRequest,
    ) -> Result<PinnedAnswer, LanFailure> {
        (**self).lan_request(device, request)
    }
    fn server_key(&self) -> Option<String> {
        (**self).server_key()
    }
    fn sign_for_plus(&self, payload: &str) -> Option<String> {
        (**self).sign_for_plus(payload)
    }
    fn secret(&self, name: &str) -> Option<String> {
        (**self).secret(name)
    }
    fn metadata_language(&self) -> String {
        (**self).metadata_language()
    }

    fn metadata_candidates(
        &self,
        query: &str,
        kind: &str,
        year: Option<u32>,
    ) -> Vec<MatchCandidate> {
        (**self).metadata_candidates(query, kind, year)
    }

    fn metadata_episodes(&self, tmdb_id: u64, season: u32) -> Vec<EpisodeInfo> {
        (**self).metadata_episodes(tmdb_id, season)
    }
    fn get_service(&self, type_id: TypeId) -> Option<Arc<dyn Any + Send + Sync>> {
        (**self).get_service(type_id)
    }
    fn contributions(&self, point: &str) -> Vec<Contribution> {
        (**self).contributions(point)
    }
}

#[cfg(test)]
mod tests {
    use axum::response::IntoResponse;
    use serde_json::json;

    use super::*;

    use kroma_module_wire::NotificationEvent;

    use crate::testing;
    use crate::testing::fixtures::user;

    #[test]
    fn the_arc_blanket_impl_forwards_the_addressed_methods() {
        let host = Arc::new(testing::StubHost::new());
        let via_arc: &dyn HostCtx = &host;

        via_arc.publish_to(
            "ana",
            Event::new("notification.created", serde_json::json!({})),
        );
        let spec = NotificationSpec::new(
            NotificationEvent::RequestApproved,
            "notifications.request.approved.title",
            "notifications.request.approved.body",
        );
        assert_eq!(via_arc.notify(&Audience::user("ana"), &spec), 1);
        assert_eq!(
            via_arc.resolve_notifications(
                &NotificationSubject::request("req-7"),
                NotificationEvent::RequestSubmitted,
                Some("ana"),
            ),
            1
        );

        assert_eq!(
            host.published(),
            [(Some("ana".to_string()), "notification.created".to_string())]
        );
        assert_eq!(
            host.settlements(),
            [NotificationSettle::every(
                NotificationSubject::request("req-7"),
                NotificationEvent::RequestSubmitted,
                Some("ana"),
            )]
        );
        assert_eq!(
            host.notifications()
                .iter()
                .map(|(_, s)| s.event.as_str())
                .collect::<Vec<_>>(),
            ["request.approved"]
        );
    }

    #[derive(Default)]
    struct Recorder {
        calls: std::sync::Mutex<Vec<String>>,
    }

    impl Recorder {
        fn note(&self, what: &str) {
            self.calls.lock().unwrap().push(what.to_string());
        }
        fn calls(&self) -> Vec<String> {
            self.calls.lock().unwrap().clone()
        }
    }

    impl HostCtx for Recorder {
        fn data_dir(&self) -> &Path {
            Path::new("/recorder")
        }
        fn session_user(&self, token: &str) -> Option<User> {
            self.note(&format!("session_user:{token}"));
            None
        }
        fn require(&self, _user: &User, _perm: Permission) -> Result<(), Response> {
            self.note("require");
            Ok(())
        }
        fn require_any_admin(&self, _user: &User) -> Result<(), Response> {
            self.note("require_any_admin");
            Ok(())
        }
        fn lerr(&self, _user: &User, _status: StatusCode, _key: &str) -> Response {
            self.note("lerr");
            StatusCode::FORBIDDEN.into_response()
        }
        fn setting_str(&self, key: &str, _default: &str) -> String {
            self.note("setting_str");
            format!("str:{key}")
        }
        fn setting_bool(&self, _key: &str, _default: bool) -> bool {
            self.note("setting_bool");
            true
        }
        fn setting_i64(&self, _key: &str, _default: i64) -> i64 {
            self.note("setting_i64");
            42
        }
        fn set_settings(&self, _patch: std::collections::BTreeMap<String, serde_json::Value>) {
            self.note("set_settings");
        }
        fn publish(&self, _event: Event) {
            self.note("publish");
        }
        fn publish_to(&self, user_id: &str, _event: Event) {
            self.note(&format!("publish_to:{user_id}"));
        }
        fn notify(&self, _audience: &Audience, _spec: &NotificationSpec) -> usize {
            self.note("notify");
            7
        }
        fn settle_notifications(&self, _settle: &NotificationSettle) -> usize {
            self.note("settle_notifications");
            7
        }
        fn trigger_job(&self, key: &'static str, _reason: &'static str) {
            self.note(&format!("trigger_job:{key}"));
        }
        fn module_enabled(&self, _id: &str) -> bool {
            self.note("module_enabled");
            false
        }
        fn library_folders(&self) -> Vec<LibraryFolders> {
            self.note("library_folders");
            Vec::new()
        }
        fn secret(&self, name: &str) -> Option<String> {
            self.note(&format!("secret:{name}"));
            Some("key".into())
        }
        fn metadata_language(&self) -> String {
            self.note("metadata_language");
            "fr-FR".into()
        }
        fn metadata_candidates(
            &self,
            query: &str,
            _kind: &str,
            _year: Option<u32>,
        ) -> Vec<MatchCandidate> {
            self.note(&format!("metadata_candidates:{query}"));
            Vec::new()
        }
        fn metadata_episodes(&self, tmdb_id: u64, season: u32) -> Vec<EpisodeInfo> {
            self.note(&format!("metadata_episodes:{tmdb_id}:{season}"));
            Vec::new()
        }
        fn contributions(&self, point: &str) -> Vec<Contribution> {
            self.note(&format!("contributions:{point}"));
            Vec::new()
        }
        fn get_service(&self, _t: TypeId) -> Option<Arc<dyn Any + Send + Sync>> {
            self.note("get_service");
            None
        }
    }

    #[test]
    fn a_host_without_televisions_lists_none_and_finds_the_one_asked_absent() {
        let host: Arc<Recorder> = Arc::new(Recorder::default());
        let request = PinnedRequest {
            url: "https://192.168.1.20/api/0/config".into(),
            method: "GET".into(),
            ..PinnedRequest::default()
        };

        let listening = host.lan_televisions();
        let own = host.lan_televisions_of("ana");
        let answered = host.lan_request("d1", &request);

        assert!(listening.is_empty());
        assert!(own.is_empty());
        assert_eq!(answered, Err(LanFailure::Absent));
        assert!(host.calls().is_empty());
    }

    #[test]
    fn a_host_without_a_key_of_its_own_signs_nothing() {
        let host: Arc<Recorder> = Arc::new(Recorder::default());

        assert_eq!(host.server_key(), None);
        assert_eq!(host.sign_for_plus("{}"), None);
    }

    #[test]
    fn a_host_that_reserves_no_topic_and_has_no_tunnel_says_so() {
        let host: Arc<Recorder> = Arc::new(Recorder::default());

        assert!(!host.reserves_topic("library.scan"));
        assert_eq!(host.network_seal(), kroma_module_wire::NetworkSeal::None);
    }

    #[test]
    fn what_a_host_answers_of_its_own_is_the_same_through_an_arc() {
        let settings = json!({ "quality": "1080p" });
        let host: Arc<dyn HostCtx> = Arc::new(
            testing::StubHost::new()
                .with_core_topics(&["library.scan"])
                .with_network_seal(kroma_module_wire::NetworkSeal::Down)
                .with_module_settings(settings.as_object().unwrap().clone()),
        );

        let refused = host.lerr(&user(), StatusCode::FORBIDDEN, "errors.forbidden");

        assert!(host.reserves_topic("library.scan"));
        assert!(!host.reserves_topic("notes.saved"));
        assert_eq!(host.network_seal(), kroma_module_wire::NetworkSeal::Down);
        assert_eq!(host.module_settings().unwrap(), settings);
        assert_eq!(refused.status(), StatusCode::FORBIDDEN);
    }

    #[test]
    fn every_call_through_an_arc_reaches_the_host_inside_it() {
        let inner = Arc::new(Recorder::default());
        let host: Arc<Recorder> = inner.clone();

        let user = user();

        assert_eq!(host.data_dir(), Path::new("/recorder"));
        assert!(host.session_user("tok").is_none());
        host.require(&user, Permission::Playback).unwrap();
        host.require_any_admin(&user).unwrap();
        host.lerr(&user, StatusCode::FORBIDDEN, "errors.forbidden");
        assert!(host.module_settings().is_err());
        assert_eq!(host.setting_str("k", "d"), "str:k");
        assert!(host.setting_bool("k", false));
        assert_eq!(host.setting_i64("k", 0), 42);
        host.set_settings(std::collections::BTreeMap::new());
        host.publish(Event::new("t", json!({})));
        host.publish_to("u1", Event::new("t", json!({})));
        let spec = NotificationSpec::new(
            NotificationEvent::RequestApproved,
            "notifications.request.approved.title",
            "notifications.request.approved.body",
        );
        assert_eq!(host.notify(&Audience::user("u1"), &spec), 7);
        let subject = NotificationSubject::request("req-7");
        let settled = host.resolve_notifications(&subject, NotificationEvent::RequestSubmitted, None);
        assert_eq!(settled, 7);
        assert!(host.contributions("embedder").is_empty());
        host.trigger_job("acquisition.search", "test");
        assert!(!host.module_enabled("tv.kroma.indexer"));
        assert!(host.library_folders().is_empty());
        assert_eq!(host.secret("tmdb").as_deref(), Some("key"));
        assert_eq!(host.metadata_language(), "fr-FR");
        assert!(host.metadata_candidates("Dune", "movie", Some(2021)).is_empty());
        assert!(host.metadata_episodes(1399, 2).is_empty());
        assert!(host.get_service(TypeId::of::<u8>()).is_none());

        assert_eq!(
            inner.calls(),
            [
                "session_user:tok",
                "require",
                "require_any_admin",
                "lerr",
                "setting_str",
                "setting_bool",
                "setting_i64",
                "set_settings",
                "publish",
                "publish_to:u1",
                "notify",
                "settle_notifications",
                "contributions:embedder",
                "trigger_job:acquisition.search",
                "module_enabled",
                "library_folders",
                "secret:tmdb",
                "metadata_language",
                "metadata_candidates:Dune",
                "metadata_episodes:1399:2",
                "get_service",
            ]
        );
    }
}
