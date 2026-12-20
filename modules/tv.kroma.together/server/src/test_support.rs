use kroma::points::{
    MemberState, ReportedState, RoomCommand, RoomReportAsk, RoomStartAsk, Watcher,
};

use crate::room::Room;
use crate::told::Told;
use crate::turn::{Refused, Turn};

pub(crate) const T0: i64 = 1_766_230_000_000;

pub(crate) fn watcher(user_id: &str, name: &str) -> Watcher {
    Watcher {
        user_id: user_id.into(),
        name: name.into(),
        avatar_url: None,
        kids: false,
    }
}

pub(crate) fn ana() -> Watcher {
    watcher("u-1", "Ana")
}

pub(crate) fn leo() -> Watcher {
    watcher("u-2", "Léo")
}

pub(crate) fn sam() -> Watcher {
    watcher("u-3", "Sam")
}

pub(crate) fn mia() -> Watcher {
    Watcher {
        kids: true,
        ..watcher("u-4", "Mia")
    }
}

pub(crate) fn crowd(count: usize) -> Vec<Watcher> {
    (10..10 + count)
        .map(|n| watcher(&format!("u-{n}"), &format!("Guest {n}")))
        .collect()
}

pub(crate) fn start(invite: Vec<Watcher>) -> RoomStartAsk {
    RoomStartAsk {
        by: ana(),
        item_id: "a1b2c3".into(),
        position_ms: 0,
        invite,
    }
}

/// The room Ana opened at [`T0`], inviting Léo and Sam.
pub(crate) fn opened() -> Room {
    opened_at(T0)
}

/// [`opened`], with Ana and Léo both watching at [`T0`].
pub(crate) fn watched() -> Room {
    watched_at(T0)
}

pub(crate) fn opened_at(now_ms: i64) -> Room {
    let mut room = Room::open("r-7".into(), &start(Vec::new()), now_ms).expect("Ana fits alone");
    Turn::new(&mut room, now_ms)
        .invite("u-1", &[leo(), sam()])
        .expect("Ana invites from her own room");
    room
}

pub(crate) fn watched_at(now_ms: i64) -> Room {
    let mut room = opened_at(now_ms);
    let mut turn = Turn::new(&mut room, now_ms);
    turn.join(&leo()).expect("Léo is invited");
    turn.report(&beat("u-1", ReportedState::Watching, 0))
        .expect("Ana is in");
    turn.report(&beat("u-2", ReportedState::Watching, 0))
        .expect("Léo is in");
    drop(turn);
    room
}

pub(crate) fn beat(user_id: &str, state: ReportedState, seq: u64) -> RoomReportAsk {
    RoomReportAsk {
        room_id: "r-7".into(),
        user_id: user_id.into(),
        state,
        seq,
    }
}

pub(crate) fn pause(seq: u64, position_ms: u64) -> RoomCommand {
    RoomCommand::Pause { seq, position_ms }
}

pub(crate) fn state_of(room: &Room, user_id: &str) -> Option<MemberState> {
    room.member(user_id).map(|m| m.state)
}

/// What one turn at `now_ms` told, `act` being allowed.
pub(crate) fn told(
    room: &mut Room,
    now_ms: i64,
    act: impl FnOnce(&mut Turn) -> Result<(), Refused>,
) -> Told {
    let mut turn = Turn::new(room, now_ms);
    act(&mut turn).expect("the turn is allowed");
    turn.finish()
}
