//! The notification vocabulary: what a notification is about, and which
//! preference bucket it falls in.

use serde::{Deserialize, Serialize};

/// What a notification is about. Users switch delivery on and off per category
/// (`notification_prefs`), so these are the knobs in the settings UI.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum NotificationCategory {
    Requests,
    Media,
    Reports,
    Downloads,
    // Admin-only (`settings.manage`).
    System,
}

crate::spellings! {
    NotificationCategory {
        Requests => "requests",
        Media => "media",
        Reports => "reports",
        Downloads => "downloads",
        System => "system",
    }
}

impl NotificationCategory {
    pub const ALL: [NotificationCategory; 5] = [
        NotificationCategory::Requests,
        NotificationCategory::Media,
        NotificationCategory::Reports,
        NotificationCategory::Downloads,
        NotificationCategory::System,
    ];
}

/// The specific thing that happened. Core events are named here; anything a
/// module raises is [`NotificationEvent::Custom`], which states its category on
/// the spec instead.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum NotificationEvent {
    #[serde(rename = "request.submitted")]
    RequestSubmitted,
    #[serde(rename = "request.approved")]
    RequestApproved,
    #[serde(rename = "request.denied")]
    RequestDenied,
    #[serde(rename = "request.available")]
    RequestAvailable,
    #[serde(rename = "media.added")]
    MediaAdded,
    #[serde(rename = "media.episode")]
    MediaEpisode,
    #[serde(rename = "media.suggested")]
    MediaSuggested,
    #[serde(rename = "together.invited")]
    TogetherInvited,
    #[serde(rename = "report.submitted")]
    ReportSubmitted,
    #[serde(rename = "report.resolved")]
    ReportResolved,
    #[serde(rename = "report.dismissed")]
    ReportDismissed,
    #[serde(rename = "download.imported")]
    DownloadImported,
    #[serde(rename = "download.failed")]
    DownloadFailed,
    // The smaller copy of a title someone waited for, ready for their phone.
    #[serde(rename = "download.ready")]
    DownloadReady,
    #[serde(rename = "system.job.failed")]
    SystemJobFailed,
    #[serde(rename = "system.disk.low")]
    SystemDiskLow,
    #[serde(rename = "system.join.requested")]
    SystemJoinRequested,
    // A "push is working" message from settings. Never persisted.
    #[serde(rename = "system.test")]
    SystemTest,
    #[serde(rename = "custom")]
    Custom,
}

crate::spellings! {
    NotificationEvent {
        RequestSubmitted => "request.submitted",
        RequestApproved => "request.approved",
        RequestDenied => "request.denied",
        RequestAvailable => "request.available",
        MediaAdded => "media.added",
        MediaEpisode => "media.episode",
        MediaSuggested => "media.suggested",
        TogetherInvited => "together.invited",
        ReportSubmitted => "report.submitted",
        ReportResolved => "report.resolved",
        ReportDismissed => "report.dismissed",
        DownloadImported => "download.imported",
        DownloadFailed => "download.failed",
        DownloadReady => "download.ready",
        SystemJobFailed => "system.job.failed",
        SystemDiskLow => "system.disk.low",
        SystemJoinRequested => "system.join.requested",
        SystemTest => "system.test",
        Custom => "custom",
    }
}

impl NotificationEvent {
    /// The admin console's test bench walks this, so an event missing here is
    /// an event nobody can preview.
    pub const ALL: [NotificationEvent; 18] = [
        NotificationEvent::RequestSubmitted,
        NotificationEvent::RequestApproved,
        NotificationEvent::RequestDenied,
        NotificationEvent::RequestAvailable,
        NotificationEvent::MediaAdded,
        NotificationEvent::MediaEpisode,
        NotificationEvent::MediaSuggested,
        NotificationEvent::TogetherInvited,
        NotificationEvent::ReportSubmitted,
        NotificationEvent::ReportResolved,
        NotificationEvent::ReportDismissed,
        NotificationEvent::DownloadImported,
        NotificationEvent::DownloadFailed,
        NotificationEvent::DownloadReady,
        NotificationEvent::SystemJobFailed,
        NotificationEvent::SystemDiskLow,
        NotificationEvent::SystemJoinRequested,
        NotificationEvent::SystemTest,
    ];

    pub fn category(self) -> NotificationCategory {
        match self {
            NotificationEvent::RequestSubmitted
            | NotificationEvent::RequestApproved
            | NotificationEvent::RequestDenied
            | NotificationEvent::RequestAvailable => NotificationCategory::Requests,
            NotificationEvent::MediaAdded
            | NotificationEvent::MediaEpisode
            | NotificationEvent::MediaSuggested
            | NotificationEvent::TogetherInvited => NotificationCategory::Media,
            NotificationEvent::ReportSubmitted
            | NotificationEvent::ReportResolved
            | NotificationEvent::ReportDismissed => NotificationCategory::Reports,
            NotificationEvent::DownloadImported
            | NotificationEvent::DownloadFailed
            | NotificationEvent::DownloadReady => NotificationCategory::Downloads,
            NotificationEvent::SystemJobFailed
            | NotificationEvent::SystemDiskLow
            | NotificationEvent::SystemJoinRequested
            | NotificationEvent::SystemTest
            // Fallback bucket; a spec that means otherwise says so with `in_category`.
            | NotificationEvent::Custom => NotificationCategory::System,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_category_round_trips_through_its_wire_string() {
        for c in NotificationCategory::ALL {
            assert_eq!(NotificationCategory::parse(c.as_str()), Some(c));
        }
        assert_eq!(NotificationCategory::parse("nope"), None);
    }

    #[test]
    fn every_event_round_trips_and_has_a_category() {
        for e in NotificationEvent::ALL
            .into_iter()
            .chain([NotificationEvent::Custom])
        {
            assert_eq!(
                NotificationEvent::parse(e.as_str()),
                Some(e),
                "{}",
                e.as_str()
            );
            let json = serde_json::to_string(&e).unwrap();
            assert_eq!(json, format!("\"{}\"", e.as_str()));
        }
        assert_eq!(
            NotificationEvent::RequestDenied.category(),
            NotificationCategory::Requests
        );
        assert_eq!(
            NotificationEvent::MediaEpisode.category(),
            NotificationCategory::Media
        );
        assert_eq!(
            NotificationEvent::MediaSuggested.category(),
            NotificationCategory::Media
        );
        assert_eq!(
            NotificationEvent::TogetherInvited.category(),
            NotificationCategory::Media
        );
        assert_eq!(
            NotificationEvent::SystemDiskLow.category(),
            NotificationCategory::System
        );
        assert_eq!(
            NotificationEvent::ReportResolved.category(),
            NotificationCategory::Reports
        );
        assert_eq!(
            NotificationEvent::DownloadImported.category(),
            NotificationCategory::Downloads
        );
        assert_eq!(
            NotificationEvent::DownloadFailed.category(),
            NotificationCategory::Downloads
        );
        assert_eq!(
            NotificationEvent::DownloadReady.category(),
            NotificationCategory::Downloads
        );
    }
}
