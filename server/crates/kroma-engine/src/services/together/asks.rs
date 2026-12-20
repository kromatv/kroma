use serde::Serialize;

use crate::domain::together::{MemberReport, Reaction, RoomCommand, RoomId, Watcher};

/// A room to open: who starts it, on which title and from where, and the
/// others invited, each of whom may see the title.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Start<'a> {
    pub by: &'a Watcher,
    pub item_id: &'a str,
    pub position_ms: u64,
    pub invite: &'a [Watcher],
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub(super) struct InRoom<'a, T: Serialize> {
    pub(super) room_id: &'a RoomId,
    #[serde(flatten)]
    pub(super) ask: T,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub(super) struct ByUser<'a> {
    pub(super) user_id: &'a str,
}

#[derive(Serialize)]
pub(super) struct Joining<'a> {
    pub(super) by: &'a Watcher,
}

#[derive(Serialize)]
pub(super) struct Inviting<'a> {
    pub(super) by: &'a str,
    pub(super) invite: &'a [Watcher],
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub(super) struct Commanding<'a> {
    pub(super) user_id: &'a str,
    pub(super) command: &'a RoomCommand,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub(super) struct Reporting<'a> {
    pub(super) user_id: &'a str,
    #[serde(flatten)]
    pub(super) report: &'a MemberReport,
}

#[derive(Serialize)]
pub(super) struct Reacting<'a> {
    pub(super) by: &'a Watcher,
    pub(super) reaction: Reaction,
}

#[derive(Serialize)]
pub(super) struct Messaging<'a> {
    pub(super) by: &'a Watcher,
    pub(super) text: &'a str,
}
