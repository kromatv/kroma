//! Settling rows that no longer need anyone: every holder's row about one
//! subject, one reader's, or the single row a reader answered.

use rusqlite::{params, OptionalExtension};

use kroma_domain::{NotificationEvent, NotificationSubject};

use super::stored::{row_to_notification, NOTIFICATION_COLS};
use super::{Connection, StoredNotification};

/// Who settled a row, `None` when the server did, and when.
#[derive(Debug, Clone, Copy)]
pub struct Settling<'a> {
    pub by: Option<&'a str>,
    pub at: i64,
}

/// The rows about `subject` raised by `event`: every holder's, or with
/// `holder` only that reader's.
#[derive(Debug, Clone, Copy)]
pub struct AboutSubject<'a> {
    pub subject: &'a NotificationSubject,
    pub event: NotificationEvent,
    pub holder: Option<&'a str>,
}

/// One reader's row: whose inbox it is in, and its id.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct HeldRow {
    pub user_id: String,
    pub id: String,
}

/// Settle every open row `about` names, and report each one that moved. A row
/// settled before keeps the account that settled it first.
pub fn settle_subject(
    conn: &Connection,
    about: AboutSubject<'_>,
    settling: Settling<'_>,
) -> rusqlite::Result<Vec<HeldRow>> {
    let mut stmt = conn.prepare(
        "UPDATE notifications SET resolved_at = ?4, resolved_by = ?5 \
         WHERE subject_kind = ?1 AND subject_id = ?2 AND event = ?3 AND resolved_at IS NULL \
           AND (?6 IS NULL OR user_id = ?6) \
         RETURNING user_id, id",
    )?;
    let moved = stmt.query_map(
        params![
            about.subject.kind,
            about.subject.id,
            about.event.as_str(),
            settling.at,
            settling.by,
            about.holder
        ],
        |r| {
            Ok(HeldRow {
                user_id: r.get(0)?,
                id: r.get(1)?,
            })
        },
    )?;
    moved.collect()
}

/// Settle the one row a reader answered. Returns whether it moved: a row
/// settled before, or another reader's, does not.
pub fn settle_row(
    conn: &Connection,
    row: &HeldRow,
    settling: Settling<'_>,
) -> rusqlite::Result<bool> {
    let moved = conn.execute(
        "UPDATE notifications SET resolved_at = ?3, resolved_by = ?4 \
         WHERE user_id = ?1 AND id = ?2 AND resolved_at IS NULL",
        params![row.user_id, row.id, settling.at, settling.by],
    )?;
    Ok(moved > 0)
}

/// One of a reader's own rows, archived or not. Another reader's id finds nothing.
pub fn find_notification(
    conn: &Connection,
    user_id: &str,
    id: &str,
) -> rusqlite::Result<Option<StoredNotification>> {
    conn.query_row(
        &format!("SELECT {NOTIFICATION_COLS} FROM notifications WHERE user_id = ?1 AND id = ?2"),
        params![user_id, id],
        row_to_notification,
    )
    .optional()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::notifications::test_support::*;
    use crate::notifications::{insert_notification, list_notifications};

    const REQUEST: &str = "req-7";

    fn asked(conn: &Connection, user: &str, id: &str) {
        let mut row = new(id, 1_000);
        row.subject = Some(NotificationSubject::request(REQUEST));
        row.event = NotificationEvent::RequestSubmitted;
        insert_notification(conn, user, &row).unwrap();
    }

    fn everyone(subject: &NotificationSubject) -> AboutSubject<'_> {
        AboutSubject {
            subject,
            event: NotificationEvent::RequestSubmitted,
            holder: None,
        }
    }

    fn by(who: &str, at: i64) -> Settling<'_> {
        Settling { by: Some(who), at }
    }

    #[test]
    fn settling_a_subject_reaches_every_recipient_that_holds_it() {
        let (p, u1, u2) = pool();
        let conn = p.get().unwrap();
        asked(&conn, &u1, "n1");
        asked(&conn, &u2, "n2");
        let about = NotificationSubject::request(REQUEST);

        let mut moved = settle_subject(&conn, everyone(&about), by("mod-1", 9)).unwrap();

        moved.sort_by(|a, b| a.id.cmp(&b.id));
        assert_eq!(
            moved,
            [
                HeldRow { user_id: u1.clone(), id: "n1".into() },
                HeldRow { user_id: u2.clone(), id: "n2".into() },
            ]
        );
        for user in [&u1, &u2] {
            let row = &list_notifications(&conn, user, 50, false).unwrap()[0];
            assert_eq!(row.resolved_at, Some(9));
            assert_eq!(row.resolved_by.as_deref(), Some("mod-1"));
        }
    }

    #[test]
    fn settling_for_one_holder_leaves_the_others_asking() {
        let (p, u1, u2) = pool();
        let conn = p.get().unwrap();
        asked(&conn, &u1, "n1");
        asked(&conn, &u2, "n2");
        let about = NotificationSubject::request(REQUEST);
        let only_ana = AboutSubject {
            holder: Some(&u1),
            ..everyone(&about)
        };

        let moved = settle_subject(&conn, only_ana, by(&u1, 9)).unwrap();

        assert_eq!(moved, [HeldRow { user_id: u1.clone(), id: "n1".into() }]);
        let bo = &list_notifications(&conn, &u2, 50, false).unwrap()[0];
        assert_eq!(bo.resolved_at, None);
    }

    #[test]
    fn settling_leaves_another_subject_and_another_event_alone() {
        let (p, u1, _) = pool();
        let conn = p.get().unwrap();
        asked(&conn, &u1, "n1");
        let other = NotificationSubject::request("req-8");
        let ours = NotificationSubject::request(REQUEST);
        let wrong_event = AboutSubject {
            event: NotificationEvent::RequestApproved,
            ..everyone(&ours)
        };

        let elsewhere = settle_subject(&conn, everyone(&other), by("mod-1", 9)).unwrap();
        let differently = settle_subject(&conn, wrong_event, by("mod-1", 9)).unwrap();

        assert!(elsewhere.is_empty() && differently.is_empty());
        assert_eq!(list_notifications(&conn, &u1, 50, false).unwrap()[0].resolved_at, None);
    }

    #[test]
    fn a_row_settled_once_keeps_the_account_that_settled_it() {
        let (p, u1, _) = pool();
        let conn = p.get().unwrap();
        asked(&conn, &u1, "n1");
        let about = NotificationSubject::request(REQUEST);
        settle_subject(&conn, everyone(&about), by("ana", 9)).unwrap();

        let again = settle_subject(&conn, everyone(&about), by("bo", 20)).unwrap();

        assert!(again.is_empty());
        let row = &list_notifications(&conn, &u1, 50, false).unwrap()[0];
        assert_eq!(row.resolved_by.as_deref(), Some("ana"));
    }

    #[test]
    fn a_reader_settles_their_own_row_once_and_never_anothers() {
        let (p, u1, u2) = pool();
        let conn = p.get().unwrap();
        asked(&conn, &u1, "n1");
        let mine = HeldRow { user_id: u1.clone(), id: "n1".into() };
        let theirs = HeldRow { user_id: u2.clone(), id: "n1".into() };

        let stolen = settle_row(&conn, &theirs, by(&u2, 5)).unwrap();
        let first = settle_row(&conn, &mine, by(&u1, 9)).unwrap();
        let second = settle_row(&conn, &mine, by(&u1, 12)).unwrap();

        assert_eq!((stolen, first, second), (false, true, false));
        let row = find_notification(&conn, &u1, "n1").unwrap().unwrap();
        assert_eq!((row.resolved_at, row.resolved_by.as_deref()), (Some(9), Some(u1.as_str())));
    }

    #[test]
    fn a_reader_finds_only_their_own_row() {
        let (p, u1, u2) = pool();
        let conn = p.get().unwrap();
        asked(&conn, &u1, "n1");

        let own = find_notification(&conn, &u1, "n1").unwrap();
        let foreign = find_notification(&conn, &u2, "n1").unwrap();

        assert_eq!(own.map(|row| row.id), Some("n1".to_string()));
        assert!(foreign.is_none());
    }
}
