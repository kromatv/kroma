//! What the server pushes to its clients, and which of it changes the catalogue.

use std::collections::BTreeMap;
use std::sync::Arc;

use serde::Serialize;

use super::{Audience, NamedTitle, TitleKind};
use crate::domain::together::{Change, Peer, PeerId, Reaction, Room, RoomId, Signal, Watcher};

/// A server-pushed event. Serialized as `{ "type": "...", ...fields }`.
#[derive(Clone, Debug, Serialize)]
#[serde(tag = "type")]
pub enum ServerEvent {
    #[serde(rename = "hello")]
    Hello {
        version: &'static str,
        flags: BTreeMap<&'static str, bool>,
    },
    #[serde(rename = "scan.started")]
    ScanStarted,
    #[serde(rename = "scan.completed")]
    ScanCompleted {
        items: usize,
        shows: usize,
        libraries: usize,
    },
    #[serde(rename = "library.updated")]
    LibraryUpdated,
    #[serde(rename = "item.updated")]
    ItemUpdated { id: String },
    #[serde(rename = "show.updated")]
    ShowUpdated { id: String },
    #[serde(rename = "enrich.progress")]
    EnrichProgress { done: usize, total: usize },
    #[serde(rename = "enrich.completed")]
    EnrichCompleted { resolved: usize, total: usize },
    #[serde(rename = "probe.progress")]
    ProbeProgress { done: usize, total: usize },
    #[serde(rename = "probe.completed")]
    ProbeCompleted { total: usize },
    #[serde(rename = "playback.started")]
    PlaybackStarted { count: usize },
    #[serde(rename = "playback.updated")]
    PlaybackUpdated { count: usize },
    #[serde(rename = "playback.stopped")]
    PlaybackStopped { count: usize },
    #[serde(rename = "playback.terminate")]
    PlaybackTerminate {
        #[serde(rename = "sessionId")]
        session_id: String,
        message: String,
    },
    #[serde(rename = "cast.receiver")]
    CastReceiverChanged {
        receiver: Box<crate::model::CastReceiver>,
    },
    #[serde(rename = "cast.receiver.gone")]
    CastReceiverGone {
        #[serde(rename = "receiverId")]
        receiver_id: String,
    },
    #[serde(rename = "cast.position")]
    CastPosition {
        #[serde(rename = "receiverId")]
        receiver_id: String,
        #[serde(rename = "positionMs")]
        position_ms: i64,
        #[serde(rename = "durationMs", skip_serializing_if = "Option::is_none")]
        duration_ms: Option<i64>,
        #[serde(rename = "bufferedMs", skip_serializing_if = "Option::is_none")]
        buffered_ms: Option<i64>,
        state: crate::model::CastState,
    },
    #[serde(rename = "cast.command")]
    CastCommandIssued {
        #[serde(rename = "receiverId")]
        receiver_id: String,
        seq: u64,
        command: crate::model::CastCommand,
    },
    #[serde(rename = "cast.kicked")]
    CastKicked {
        #[serde(rename = "receiverId")]
        receiver_id: String,
    },
    #[serde(rename = "screen.request")]
    ScreenRequest {
        #[serde(rename = "screenId")]
        screen_id: String,
        #[serde(rename = "requestId")]
        request_id: String,
    },
    #[serde(rename = "lan.request")]
    LanRequest {
        #[serde(rename = "requestId")]
        request_id: String,
        module: String,
        #[serde(flatten)]
        request: kroma_module_wire::PinnedRequest,
    },
    #[serde(rename = "settings.updated")]
    SettingsUpdated,
    #[serde(rename = "flags.updated")]
    FlagsUpdated,
    #[serde(rename = "job.started")]
    JobStarted {
        key: String,
        #[serde(rename = "runId")]
        run_id: String,
    },
    #[serde(rename = "job.progress")]
    JobProgress {
        key: String,
        #[serde(rename = "runId")]
        run_id: String,
        done: usize,
        total: usize,
    },
    #[serde(rename = "job.log")]
    JobLog {
        #[serde(rename = "runId")]
        run_id: String,
        level: &'static str,
        message: String,
    },
    #[serde(rename = "job.finished")]
    JobFinished {
        key: String,
        #[serde(rename = "runId")]
        run_id: String,
        status: String,
    },
    #[serde(rename = "pipeline.stats")]
    PipelineStats {
        stages: Vec<crate::model::StageStat>,
    },
    #[serde(rename = "request.updated")]
    RequestUpdated { id: String, status: String },
    #[serde(rename = "report.updated")]
    ReportUpdated { id: String, status: String },
    #[serde(rename = "together.room")]
    TogetherRoom {
        room: Box<Room>,
        #[serde(skip_serializing_if = "Option::is_none")]
        change: Option<Box<Change>>,
    },
    #[serde(rename = "together.reaction")]
    TogetherReaction {
        #[serde(rename = "roomId")]
        room_id: RoomId,
        by: Box<Watcher>,
        reaction: Reaction,
    },
    #[serde(rename = "together.message")]
    TogetherMessage {
        #[serde(rename = "roomId")]
        room_id: RoomId,
        by: Box<Watcher>,
        text: String,
        #[serde(rename = "atMs")]
        at_ms: i64,
    },
    #[serde(rename = "together.signal")]
    TogetherSignal {
        #[serde(rename = "roomId")]
        room_id: RoomId,
        from: Box<Peer>,
        to: PeerId,
        signal: Box<Signal>,
    },
    #[serde(rename = "together.speaking")]
    TogetherSpeaking {
        #[serde(rename = "roomId")]
        room_id: RoomId,
        #[serde(rename = "userId")]
        user_id: String,
        speaking: bool,
    },
    // Module events (download.progress, vpn.status, ...) publish generically via
    // `HostCtx::publish(Event)`; the bus fans out the raw JSON, so the core owns
    // no module event type.
}

impl ServerEvent {
    /// Who hears this event once published: job activity reaches the accounts
    /// that run the server, a title's change the accounts that may see the
    /// title, anything else every signed-in client.
    pub fn audience(&self) -> Audience {
        match self {
            Self::ItemUpdated { id } => titled(TitleKind::Item, id),
            Self::ShowUpdated { id } => titled(TitleKind::Show, id),
            Self::JobStarted { .. }
            | Self::JobProgress { .. }
            | Self::JobLog { .. }
            | Self::JobFinished { .. }
            | Self::PipelineStats { .. } => Audience::Admins,
            _ => Audience::Everyone,
        }
    }

    /// Whether this event announces a change to what the catalogue holds or how
    /// it is presented: titles, their metadata and art, the probed streams, the
    /// generated rows, or the settings that shape them.
    pub fn changes_catalog(&self) -> bool {
        matches!(
            self,
            Self::ScanCompleted { .. }
                | Self::LibraryUpdated
                | Self::ItemUpdated { .. }
                | Self::ShowUpdated { .. }
                | Self::EnrichCompleted { .. }
                | Self::ProbeCompleted { .. }
                | Self::SettingsUpdated
        )
    }
}

fn titled(kind: TitleKind, id: &str) -> Audience {
    Audience::Title(Arc::new(NamedTitle::new(kind, id)))
}

const CORE_FAMILIES: [&str; 11] = [
    "cast.",
    "playback.",
    "screen.",
    "notification.",
    "viewing.",
    "presence.",
    "module.",
    "job.",
    "settings.",
    "flags.",
    "together.",
];

/// Whether `topic` names an event only the core sends: `hello`, or one of the
/// families a client or a module acts on as the core's word (a cast order, a
/// playback stop, a notification, a module or job state, a room watched
/// together). A module may not publish one.
pub fn is_core_topic(topic: &str) -> bool {
    topic == "hello" || CORE_FAMILIES.iter().any(|family| topic.starts_with(family))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_cores_control_frames_are_its_own_and_a_modules_topics_are_not() {
        let core = [
            "hello",
            "cast.command",
            "playback.terminate",
            "notification.created",
            "presence.browsing",
            "together.room",
            "flags.updated",
        ];
        let shared = [
            "request.updated",
            "download.progress",
            "tv.acme.notes/added",
            "castle",
        ];

        let reserved = core.map(is_core_topic);
        let open = shared.map(is_core_topic);

        assert_eq!(reserved, [true; 7]);
        assert_eq!(open, [false; 4]);
    }

    #[test]
    fn a_title_updated_by_enrichment_changes_the_catalogue() {
        assert!(ServerEvent::ItemUpdated { id: "m1".into() }.changes_catalog());
        assert!(ServerEvent::ShowUpdated { id: "s1".into() }.changes_catalog());
    }

    #[test]
    fn a_scan_changes_the_catalogue_only_once_it_completes() {
        let completed = ServerEvent::ScanCompleted {
            items: 1,
            shows: 0,
            libraries: 1,
        };

        assert!(!ServerEvent::ScanStarted.changes_catalog());
        assert!(completed.changes_catalog());
    }

    #[test]
    fn a_job_log_line_is_for_the_accounts_that_run_the_server() {
        let line = ServerEvent::JobLog {
            run_id: "r1".into(),
            level: "info",
            message: "loudness /media/film.mkv".into(),
        };

        assert_eq!(line.audience(), Audience::Admins);
    }

    #[test]
    fn a_title_update_is_for_who_may_see_that_title() {
        let updated = ServerEvent::ShowUpdated { id: "s1".into() };

        assert_eq!(updated.audience(), titled(TitleKind::Show, "s1"));
    }

    #[test]
    fn a_scan_is_for_everyone() {
        assert_eq!(ServerEvent::ScanStarted.audience(), Audience::Everyone);
    }

    #[test]
    fn progress_ticks_do_not_change_the_catalogue() {
        assert!(!ServerEvent::ProbeProgress { done: 1, total: 2 }.changes_catalog());
        assert!(!ServerEvent::PlaybackStarted { count: 1 }.changes_catalog());
    }
}
