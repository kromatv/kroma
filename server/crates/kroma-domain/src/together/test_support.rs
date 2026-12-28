use super::{
    KeptRoom, MemberReport, MemberState, Opening, Refused, ReportedState, RoomCommand, RoomId, RoomKey,
    Told, Turn, Watcher,
};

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

pub(crate) fn crowd(count: usize) -> Vec<Watcher> {
    (10..10 + count)
        .map(|n| watcher(&format!("u-{n}"), &format!("Guest {n}")))
        .collect()
}

pub(crate) fn r7() -> RoomId {
    RoomId::try_from("r-7".to_string()).expect("r-7 is a room id")
}

pub(crate) fn key(text: &str) -> RoomKey {
    RoomKey::try_from(text.to_string()).expect("a room key")
}

pub(crate) fn opening(invite: Vec<Watcher>) -> Result<KeptRoom, Refused> {
    let by = ana();
    let opening = Opening {
        by: &by,
        item_id: "a1b2c3",
        position_ms: 0,
        invite: &invite,
    };
    KeptRoom::open(r7(), &opening, T0)
}

pub(crate) fn opened() -> KeptRoom {
    opened_at(T0)
}

pub(crate) fn watched() -> KeptRoom {
    watched_at(T0)
}

pub(crate) fn opened_at(now_ms: i64) -> KeptRoom {
    let by = ana();
    let alone = Opening {
        by: &by,
        item_id: "a1b2c3",
        position_ms: 0,
        invite: &[],
    };
    let mut room = KeptRoom::open(r7(), &alone, now_ms).expect("Ana fits alone");
    Turn::new(&mut room, now_ms)
        .invite("u-1", &[leo(), sam()])
        .expect("Ana invites from her own room");
    room
}

pub(crate) fn watched_at(now_ms: i64) -> KeptRoom {
    let mut room = opened_at(now_ms);
    let mut turn = Turn::new(&mut room, now_ms);
    turn.join(&leo()).expect("Léo is invited");
    turn.report("u-1", &beat(ReportedState::Watching, 0))
        .expect("Ana is in");
    turn.report("u-2", &beat(ReportedState::Watching, 0))
        .expect("Léo is in");
    drop(turn);
    room
}

pub(crate) fn beat(state: ReportedState, seq: u64) -> MemberReport {
    MemberReport {
        state,
        seq,
        seat: None,
    }
}

pub(crate) fn pause(seq: u64, position_ms: u64) -> RoomCommand {
    RoomCommand::Pause { seq, position_ms }
}

pub(crate) fn state_of(room: &KeptRoom, user_id: &str) -> Option<MemberState> {
    room.member(user_id).map(|m| m.state)
}

pub(crate) fn told(
    room: &mut KeptRoom,
    now_ms: i64,
    act: impl FnOnce(&mut Turn) -> Result<(), Refused>,
) -> Told {
    let mut turn = Turn::new(room, now_ms);
    act(&mut turn).expect("the turn is allowed");
    turn.finish()
}
